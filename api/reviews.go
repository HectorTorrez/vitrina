package main

import (
	"errors"
	"math"
	"net/http"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type shopReview struct {
	ID          uint      `json:"id" gorm:"primaryKey"`
	ShopSlug    string    `json:"-" gorm:"index;not null"`
	ProductSlug string    `json:"productSlug" gorm:"not null;default:''"`
	Source      string    `json:"source" gorm:"uniqueIndex:idx_review_source,priority:1;not null"`
	SourceID    uint      `json:"-" gorm:"uniqueIndex:idx_review_source,priority:2;not null"`
	Rating      int       `json:"rating" gorm:"not null;check:rating BETWEEN 1 AND 5"`
	Comment     string    `json:"comment" gorm:"not null;default:''"`
	Author      string    `json:"author" gorm:"not null;default:''"`
	Hidden      bool      `json:"hidden" gorm:"not null;default:false"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

type reviewInput struct {
	Rating  int    `json:"rating"`
	Comment string `json:"comment"`
}

type publicReview struct {
	ProductSlug string `json:"productSlug"`
	Rating      int    `json:"rating"`
	Comment     string `json:"comment"`
	Author      string `json:"author"`
	Date        string `json:"date"`
}

type ratingStat struct {
	Count   int     `json:"count"`
	Average float64 `json:"average"`
}

type reviewSummary struct {
	ratingStat
	Items     []publicReview        `json:"items"`
	ByProduct map[string]ratingStat `json:"byProduct"`
}

const (
	maxReviewComment   = 600
	publicReviewsShown = 40
	reviewEditWindow   = 60 * 24 * time.Hour
)

func reviewAuthor(name string) string {
	words := strings.Fields(name)
	if len(words) == 0 {
		return ""
	}
	author := words[0]
	if len(words) > 1 {
		for _, r := range words[1] {
			if unicode.IsLetter(r) {
				author += " " + string(unicode.ToUpper(r)) + "."
				break
			}
		}
	}
	return author
}

func toPublicReview(r shopReview, loc *time.Location) publicReview {
	return publicReview{ProductSlug: r.ProductSlug, Rating: r.Rating, Comment: r.Comment, Author: r.Author, Date: r.CreatedAt.In(loc).Format(localDate)}
}

func findReview(db *gorm.DB, source string, sourceID uint) (*publicReview, error) {
	var r shopReview
	err := db.Take(&r, "source = ? AND source_id = ?", source, sourceID).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	out := toPublicReview(r, shopZone)
	return &out, nil
}

func saveReview(db *gorm.DB, shopSlug, productSlug, source string, sourceID uint, customer string, input reviewInput, now time.Time) error {
	if input.Rating < 1 || input.Rating > 5 {
		return validationError("Elegí de 1 a 5 estrellas")
	}
	comment := strings.TrimSpace(input.Comment)
	if utf8.RuneCountInString(comment) > maxReviewComment {
		return validationError("El comentario puede tener hasta 600 caracteres")
	}
	var existing shopReview
	err := db.Take(&existing, "source = ? AND source_id = ?", source, sourceID).Error
	if err == nil && now.Sub(existing.CreatedAt) > reviewEditWindow {
		return validationError("Ya no podés cambiar esta opinión")
	}
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}
	review := shopReview{
		ShopSlug: shopSlug, ProductSlug: productSlug, Source: source, SourceID: sourceID,
		Rating: input.Rating, Comment: comment, Author: reviewAuthor(customer),
	}
	return db.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "source"}, {Name: "source_id"}},
		DoUpdates: clause.AssignmentColumns([]string{"rating", "comment", "updated_at"}),
	}).Create(&review).Error
}

func roundRating(sum, count int) float64 {
	if count == 0 {
		return 0
	}
	return math.Round(float64(sum)/float64(count)*10) / 10
}

func loadReviewSummary(db *gorm.DB, s shop) (reviewSummary, error) {
	summary := reviewSummary{Items: []publicReview{}, ByProduct: map[string]ratingStat{}}
	var rows []shopReview
	if err := db.Where("shop_slug = ? AND hidden = ?", s.Slug, false).Order("created_at DESC, id DESC").Find(&rows).Error; err != nil {
		return summary, err
	}
	sum := 0
	sums := map[string][2]int{}
	loc := s.location()
	for i, r := range rows {
		sum += r.Rating
		if r.ProductSlug != "" {
			v := sums[r.ProductSlug]
			sums[r.ProductSlug] = [2]int{v[0] + r.Rating, v[1] + 1}
		}
		if i < publicReviewsShown {
			summary.Items = append(summary.Items, toPublicReview(r, loc))
		}
	}
	summary.Count = len(rows)
	summary.Average = roundRating(sum, len(rows))
	for slug, v := range sums {
		summary.ByProduct[slug] = ratingStat{Count: v[1], Average: roundRating(v[0], v[1])}
	}
	return summary, nil
}

func loadPanelReviews(db *gorm.DB, slugs []string) (map[string][]shopReview, error) {
	out := map[string][]shopReview{}
	if len(slugs) == 0 {
		return out, nil
	}
	var rows []shopReview
	if err := db.Where("shop_slug IN ?", slugs).Order("created_at DESC, id DESC").Limit(500 * len(slugs)).Find(&rows).Error; err != nil {
		return out, err
	}
	for _, r := range rows {
		out[r.ShopSlug] = append(out[r.ShopSlug], r)
	}
	return out, nil
}

func setReviewHidden(db *gorm.DB, shopSlug string, id uint, hidden bool) error {
	result := db.Model(&shopReview{}).Where("id = ? AND shop_slug = ?", id, shopSlug).Update("hidden", hidden)
	if result.Error == nil && result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return result.Error
}

func bookingReviewRoutes(mux *http.ServeMux, db *gorm.DB) {
	mux.HandleFunc("POST /api/bookings/{token}/review", func(w http.ResponseWriter, r *http.Request) {
		var input reviewInput
		if !readJSON(w, r, &input, 8*1024) {
			return
		}
		token := r.PathValue("token")
		if !tokenPattern.MatchString(token) {
			writeError(w, gorm.ErrRecordNotFound)
			return
		}
		q := db.WithContext(r.Context())
		var booking reservation
		if err := q.Take(&booking, "manage_token = ?", token).Error; err != nil {
			writeError(w, err)
			return
		}
		now := time.Now()
		if booking.CancelledAt != nil || booking.EndsAt.After(now) {
			writeError(w, validationError("Podés opinar después de tu cita"))
			return
		}
		if err := saveReview(q, booking.ShopSlug, booking.ServiceSlug, "booking", booking.ID, booking.Customer, input, now); err != nil {
			writeError(w, err)
			return
		}
		liveHub.publish(booking.ShopSlug, "shop")
		detail, err := loadPublicBookingByToken(q, token, now)
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, detail)
	})
}
