package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"strings"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type waitlistEntry struct {
	ID          uint   `gorm:"primaryKey"`
	ShopSlug    string `gorm:"uniqueIndex:idx_waitlist_unique,priority:1;not null"`
	ProductSlug string `gorm:"uniqueIndex:idx_waitlist_unique,priority:2;not null"`
	Date        string `gorm:"uniqueIndex:idx_waitlist_unique,priority:3;not null;default:''"`
	Email       string `gorm:"uniqueIndex:idx_waitlist_unique,priority:4;not null"`
	Locale      string `gorm:"not null;default:''"`
	CreatedAt   time.Time
	NotifiedAt  *time.Time `gorm:"index"`
}

const (
	maxWaitlistPerItem   = 500
	waitlistPollInterval = 2 * time.Minute
)

var emailDelivery *resendDelivery

func joinWaitlist(db *gorm.DB, shopSlug, productSlug, date, rawEmail, locale string, now time.Time) error {
	email, err := cleanOptionalEmail(rawEmail)
	if err != nil {
		return err
	}
	if email == "" {
		return validationError("Indicá tu correo para avisarte")
	}
	var s shop
	if err := db.Omit("Products").Take(&s, "slug = ?", shopSlug).Error; err != nil {
		return err
	}
	var p product
	if err := db.Take(&p, "shop_slug = ? AND slug = ? AND hidden = ?", shopSlug, productSlug, false).Error; err != nil {
		return err
	}
	if date == "" {
		if p.Available && (p.Stock == nil || *p.Stock > 0) {
			return validationError("Esta ficha ya está disponible")
		}
	} else {
		if p.Kind != "service" {
			return validationError("Elegí una fecha válida")
		}
		if _, err := bookableDate(date, now, s.location(), s.bookingHorizonDays()); err != nil {
			return err
		}
	}
	var pending int64
	if err := db.Model(&waitlistEntry{}).Where("shop_slug = ? AND product_slug = ? AND notified_at IS NULL", shopSlug, productSlug).Count(&pending).Error; err != nil {
		return err
	}
	if pending >= maxWaitlistPerItem {
		return validationError("La lista de espera está llena")
	}
	if locale != "en" {
		locale = "es"
	}
	entry := waitlistEntry{ShopSlug: shopSlug, ProductSlug: productSlug, Date: date, Email: email, Locale: locale}
	return db.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "shop_slug"}, {Name: "product_slug"}, {Name: "date"}, {Name: "email"}},
		DoUpdates: clause.Assignments(map[string]any{"notified_at": nil, "locale": locale}),
	}).Create(&entry).Error
}

func loadWaitlistCounts(db *gorm.DB, slugs []string) (map[string]map[string]int, error) {
	out := map[string]map[string]int{}
	if len(slugs) == 0 {
		return out, nil
	}
	var rows []struct {
		ShopSlug    string
		ProductSlug string
		Count       int
	}
	err := db.Model(&waitlistEntry{}).Select("shop_slug, product_slug, count(*) AS count").
		Where("shop_slug IN ? AND notified_at IS NULL", slugs).Group("shop_slug, product_slug").Scan(&rows).Error
	for _, r := range rows {
		if out[r.ShopSlug] == nil {
			out[r.ShopSlug] = map[string]int{}
		}
		out[r.ShopSlug][r.ProductSlug] = r.Count
	}
	return out, err
}

func waitlistEmailContent(s shop, p product, date, link, locale string) (subject, text string) {
	if locale == "en" {
		if date != "" {
			return fmt.Sprintf("A time opened up for %s on %s", p.Name, date),
				fmt.Sprintf("Good news: %s now has a free time for %s on %s.\n\nBook it before someone else does:\n%s\n\nYou got this email because you asked %s to let you know.", s.Name, p.Name, date, link, s.Name)
		}
		return fmt.Sprintf("%s is available again", p.Name),
			fmt.Sprintf("Good news: %s is available again at %s.\n\n%s\n\nYou got this email because you asked %s to let you know.", p.Name, s.Name, link, s.Name)
	}
	if date != "" {
		return fmt.Sprintf("Se liberó un horario para %s el %s", p.Name, date),
			fmt.Sprintf("Buenas noticias: %s tiene un horario libre para %s el %s.\n\nReservalo antes de que lo tome alguien más:\n%s\n\nRecibís este correo porque pediste que %s te avisara.", s.Name, p.Name, date, link, s.Name)
	}
	return fmt.Sprintf("%s ya está disponible", p.Name),
		fmt.Sprintf("Buenas noticias: %s volvió a estar disponible en %s.\n\n%s\n\nRecibís este correo porque pediste que %s te avisara.", p.Name, s.Name, link, s.Name)
}

func processWaitlist(ctx context.Context, db *gorm.DB, delivery *resendDelivery, now time.Time) (int, error) {
	q := db.WithContext(ctx)
	var entries []waitlistEntry
	if err := q.Where("notified_at IS NULL").Order("id").Limit(1000).Find(&entries).Error; err != nil {
		return 0, err
	}
	type key struct{ shop, product, date string }
	groups := map[key][]waitlistEntry{}
	var order []key
	for _, e := range entries {
		k := key{e.ShopSlug, e.ProductSlug, e.Date}
		if _, ok := groups[k]; !ok {
			order = append(order, k)
		}
		groups[k] = append(groups[k], e)
	}
	sent := 0
	for _, k := range order {
		var s shop
		var p product
		err := q.Omit("Products").Take(&s, "slug = ?", k.shop).Error
		if err == nil {
			err = q.Take(&p, "shop_slug = ? AND slug = ?", k.shop, k.product).Error
		}
		group := groups[k]
		expire := errors.Is(err, gorm.ErrRecordNotFound)
		if err != nil && !expire {
			return sent, err
		}
		ready := false
		if !expire && !p.Hidden {
			if k.date == "" {
				ready = p.Available && (p.Stock == nil || *p.Stock > 0)
			} else if date, dateErr := bookableDate(k.date, now, s.location(), s.bookingHorizonDays()); dateErr != nil {
				expire = true
			} else if p.Available {
				slots, err := openSlots(q, s, p, date, now, "", 0)
				if err != nil {
					return sent, err
				}
				ready = len(slots) > 0
			}
		}
		if !ready && !expire {
			continue
		}
		ids := make([]uint, 0, len(group))
		for _, e := range group {
			ids = append(ids, e.ID)
			if expire {
				continue
			}
			link := delivery.origin
			link.Path = "/tienda/" + s.Slug + "/" + p.Slug
			subject, text := waitlistEmailContent(s, p, k.date, link.String(), e.Locale)
			if err := delivery.send(ctx, []string{e.Email}, subject, text, fmt.Sprintf("vitrina-waitlist/%d/%d", e.ID, e.CreatedAt.Unix())); err != nil {
				log.Printf("aviso de lista de espera %d: %v", e.ID, err)
				continue
			}
			sent++
		}
		if err := q.Model(&waitlistEntry{}).Where("id IN ?", ids).Update("notified_at", now).Error; err != nil {
			return sent, err
		}
	}
	return sent, nil
}

func startWaitlistWorker(ctx context.Context, db *gorm.DB, delivery *resendDelivery) {
	if delivery == nil {
		return
	}
	ticker := time.NewTicker(waitlistPollInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ticker.C:
			runCtx, cancel := context.WithTimeout(ctx, time.Minute)
			sent, err := processWaitlist(runCtx, db, delivery, time.Now())
			cancel()
			if err != nil {
				log.Printf("Error procesando la lista de espera: %v", err)
			} else if sent > 0 {
				log.Printf("Avisos de lista de espera enviados: %d", sent)
			}
		case <-ctx.Done():
			return
		}
	}
}

func waitlistRoutes(mux *http.ServeMux, db *gorm.DB) {
	mux.HandleFunc("POST /api/shops/{slug}/waitlist", func(w http.ResponseWriter, r *http.Request) {
		if emailDelivery == nil {
			http.Error(w, "Los avisos por correo no están disponibles", http.StatusServiceUnavailable)
			return
		}
		slug := r.PathValue("slug")
		var input struct {
			Product string `json:"product"`
			Date    string `json:"date"`
			Email   string `json:"email"`
			Locale  string `json:"locale"`
		}
		if !readJSON(w, r, &input, 4*1024) {
			return
		}
		if !validSlug(slug) || !validSlug(input.Product) {
			writeError(w, gorm.ErrRecordNotFound)
			return
		}
		err := joinWaitlist(db.WithContext(r.Context()), slug, input.Product, strings.TrimSpace(input.Date), input.Email, input.Locale, time.Now())
		if err != nil {
			writeError(w, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}
