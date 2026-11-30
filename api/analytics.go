package main

import (
	"math"
	"net/http"
	"regexp"
	"sort"
	"strings"
	"time"

	"gorm.io/gorm"
)

type shopEvent struct {
	ID         uint      `gorm:"primaryKey"`
	ShopSlug   string    `gorm:"index:idx_shop_events,priority:1;not null"`
	EventType  string    `gorm:"index:idx_shop_events,priority:2;not null"`
	TargetSlug string    `gorm:"not null;default:''"`
	Source     string    `gorm:"not null;default:''"`
	CreatedAt  time.Time `gorm:"index:idx_shop_events,priority:3;not null"`
}

type topItemStat struct {
	Slug  string `json:"slug"`
	Views int64  `json:"views"`
}

type dailyStat struct {
	Date     string `json:"date"`
	Views    int64  `json:"views"`
	Clicks   int64  `json:"clicks"`
	Bookings int64  `json:"bookings"`
}

type sourceStat struct {
	Source string `json:"source"`
	Views  int64  `json:"views"`
}

type shopAnalytics struct {
	Views30d              int64         `json:"views30d"`
	ProductViews30d       int64         `json:"productViews30d"`
	WhatsappClicks30d     int64         `json:"whatsappClicks30d"`
	Bookings30d           int64         `json:"bookings30d"`
	Orders30d             int64         `json:"orders30d"`
	ConversionRate30d     float64       `json:"conversionRate30d"`
	PrevViews30d          int64         `json:"prevViews30d,omitempty"`
	PrevProductViews30d   int64         `json:"prevProductViews30d,omitempty"`
	PrevWhatsappClicks30d int64         `json:"prevWhatsappClicks30d,omitempty"`
	PrevBookings30d       int64         `json:"prevBookings30d,omitempty"`
	PrevOrders30d         int64         `json:"prevOrders30d,omitempty"`
	PrevConversionRate30d float64       `json:"prevConversionRate30d,omitempty"`
	TopItems              []topItemStat `json:"topItems"`
	Daily                 []dailyStat   `json:"daily,omitempty"`
	Sources               []sourceStat  `json:"sources,omitempty"`
	AdvancedLocked        bool          `json:"advancedLocked,omitempty"`
}

var eventSourcePattern = regexp.MustCompile(`^[a-z0-9_-]{1,32}$`)

func cleanEventSource(raw string) string {
	s := strings.ToLower(strings.TrimSpace(raw))
	if s == "" || !eventSourcePattern.MatchString(s) {
		return "direct"
	}
	return s
}

func computeConversionRate(views, actions int64) float64 {
	if views <= 0 {
		return 0
	}
	return math.Round((float64(actions)/float64(views))*1000) / 10
}

func analyticsRoutes(mux *http.ServeMux, db *gorm.DB) {
	mux.HandleFunc("POST /api/shops/{slug}/events", func(w http.ResponseWriter, r *http.Request) {
		shopSlug := r.PathValue("slug")
		if !validSlug(shopSlug) {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		var input struct {
			Type   string `json:"type"`
			Target string `json:"target"`
			Source string `json:"source"`
		}
		if !readJSON(w, r, &input, 1024) {
			return
		}
		if input.Type != "shop_view" && input.Type != "product_view" && input.Type != "whatsapp_click" {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		if input.Target != "" && !validSlug(input.Target) {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		q := db.WithContext(r.Context())
		var exists int64
		if err := q.Model(&shop{}).Where("slug = ?", shopSlug).Count(&exists).Error; err != nil || exists == 0 {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		_ = q.Create(&shopEvent{
			ShopSlug:   shopSlug,
			EventType:  input.Type,
			TargetSlug: input.Target,
			Source:     cleanEventSource(input.Source),
			CreatedAt:  time.Now(),
		}).Error
		w.WriteHeader(http.StatusNoContent)
	})
}

func loadPanelAnalytics(db *gorm.DB, email string, shopsBySlug map[string]shop) map[string]shopAnalytics {
	result := make(map[string]shopAnalytics)
	now := time.Now()
	since30 := now.AddDate(0, 0, -30)
	since60 := now.AddDate(0, 0, -60)
	since14 := now.AddDate(0, 0, -14)
	sub := db.Model(&shopMembership{}).Select("shop_slug").Where("seller_email = ?", email)

	// 1. Event counts for current 30d and previous 30d.
	type countRow struct {
		ShopSlug  string
		EventType string
		Period    string
		Count     int64
	}
	var counts []countRow
	if err := db.Model(&shopEvent{}).
		Select("shop_slug, event_type, CASE WHEN created_at >= ? THEN 'cur' ELSE 'prev' END as period, count(*) as count", since30).
		Where("shop_slug IN (?) AND created_at >= ?", sub, since60).
		Group("shop_slug, event_type, period").
		Scan(&counts).Error; err != nil {
		return result
	}
	for _, row := range counts {
		stat := result[row.ShopSlug]
		if row.Period == "cur" {
			switch row.EventType {
			case "shop_view":
				stat.Views30d = row.Count
			case "product_view":
				stat.ProductViews30d = row.Count
			case "whatsapp_click":
				stat.WhatsappClicks30d = row.Count
			}
		} else {
			switch row.EventType {
			case "shop_view":
				stat.PrevViews30d = row.Count
			case "product_view":
				stat.PrevProductViews30d = row.Count
			case "whatsapp_click":
				stat.PrevWhatsappClicks30d = row.Count
			}
		}
		result[row.ShopSlug] = stat
	}

	// 2. Bookings & Orders counts (current 30d and previous 30d).
	type periodCountRow struct {
		ShopSlug string
		Period   string
		Count    int64
	}
	var bookingCounts []periodCountRow
	if err := db.Model(&reservation{}).
		Select("shop_slug, CASE WHEN created_at >= ? THEN 'cur' ELSE 'prev' END as period, count(*) as count", since30).
		Where("shop_slug IN (?) AND cancelled_at IS NULL AND created_at >= ?", sub, since60).
		Group("shop_slug, period").
		Scan(&bookingCounts).Error; err == nil {
		for _, row := range bookingCounts {
			stat := result[row.ShopSlug]
			if row.Period == "cur" {
				stat.Bookings30d = row.Count
			} else {
				stat.PrevBookings30d = row.Count
			}
			result[row.ShopSlug] = stat
		}
	}

	var orderCounts []periodCountRow
	if err := db.Model(&shopOrder{}).
		Select("shop_slug, CASE WHEN created_at >= ? THEN 'cur' ELSE 'prev' END as period, count(*) as count", since30).
		Where("shop_slug IN (?) AND status <> 'cancelled' AND created_at >= ?", sub, since60).
		Group("shop_slug, period").
		Scan(&orderCounts).Error; err == nil {
		for _, row := range orderCounts {
			stat := result[row.ShopSlug]
			if row.Period == "cur" {
				stat.Orders30d = row.Count
			} else {
				stat.PrevOrders30d = row.Count
			}
			result[row.ShopSlug] = stat
		}
	}

	// 3. Top viewed items (last 30d).
	type topRow struct {
		ShopSlug   string
		TargetSlug string
		Count      int64
	}
	var top []topRow
	if err := db.Model(&shopEvent{}).
		Select("shop_slug, target_slug, count(*) as count").
		Where("shop_slug IN (?) AND event_type = ? AND target_slug <> '' AND created_at >= ?", sub, "product_view", since30).
		Group("shop_slug, target_slug").
		Order("count DESC").
		Scan(&top).Error; err == nil {
		for _, row := range top {
			stat := result[row.ShopSlug]
			if len(stat.TopItems) < 5 {
				stat.TopItems = append(stat.TopItems, topItemStat{Slug: row.TargetSlug, Views: row.Count})
				result[row.ShopSlug] = stat
			}
		}
	}

	// 4. Sources breakdown (last 30d, shop_view events) for Pro shops.
	type srcRow struct {
		ShopSlug string
		Source   string
		Count    int64
	}
	var sources []srcRow
	if err := db.Model(&shopEvent{}).
		Select("shop_slug, CASE WHEN source = '' THEN 'direct' ELSE source END as source, count(*) as count").
		Where("shop_slug IN (?) AND event_type = 'shop_view' AND created_at >= ?", sub, since30).
		Group("shop_slug, CASE WHEN source = '' THEN 'direct' ELSE source END").
		Order("count DESC").
		Scan(&sources).Error; err == nil {
		for _, row := range sources {
			if !shopsBySlug[row.ShopSlug].isPro() {
				continue
			}
			stat := result[row.ShopSlug]
			if len(stat.Sources) < 8 {
				stat.Sources = append(stat.Sources, sourceStat{Source: row.Source, Views: row.Count})
				result[row.ShopSlug] = stat
			}
		}
	}

	// 5. 14-day daily trend for Pro shops.
	proSlugs := make([]string, 0, len(shopsBySlug))
	for slug, s := range shopsBySlug {
		if s.isPro() {
			proSlugs = append(proSlugs, slug)
		}
	}
	if len(proSlugs) > 0 {
		type rawEvent struct {
			ShopSlug  string
			EventType string
			CreatedAt time.Time
		}
		var evs []rawEvent
		_ = db.Model(&shopEvent{}).
			Select("shop_slug, event_type, created_at").
			Where("shop_slug IN ? AND event_type IN ('shop_view', 'whatsapp_click') AND created_at >= ?", proSlugs, since14).
			Find(&evs).Error

		type rawBooking struct {
			ShopSlug  string
			CreatedAt time.Time
		}
		var bks []rawBooking
		_ = db.Model(&reservation{}).
			Select("shop_slug, created_at").
			Where("shop_slug IN ? AND cancelled_at IS NULL AND created_at >= ?", proSlugs, since14).
			Find(&bks).Error

		dailyMap := make(map[string]map[string]*dailyStat, len(proSlugs))
		for _, slug := range proSlugs {
			loc := shopsBySlug[slug].location()
			today := now.In(loc)
			m := make(map[string]*dailyStat, 14)
			for i := 13; i >= 0; i-- {
				d := today.AddDate(0, 0, -i).Format(localDate)
				m[d] = &dailyStat{Date: d}
			}
			dailyMap[slug] = m
		}
		for _, ev := range evs {
			loc := shopsBySlug[ev.ShopSlug].location()
			d := ev.CreatedAt.In(loc).Format(localDate)
			if bucket := dailyMap[ev.ShopSlug][d]; bucket != nil {
				if ev.EventType == "shop_view" {
					bucket.Views++
				} else if ev.EventType == "whatsapp_click" {
					bucket.Clicks++
				}
			}
		}
		for _, bk := range bks {
			loc := shopsBySlug[bk.ShopSlug].location()
			d := bk.CreatedAt.In(loc).Format(localDate)
			if bucket := dailyMap[bk.ShopSlug][d]; bucket != nil {
				bucket.Bookings++
			}
		}
		for slug, m := range dailyMap {
			series := make([]dailyStat, 0, len(m))
			for _, item := range m {
				series = append(series, *item)
			}
			sort.Slice(series, func(i, j int) bool { return series[i].Date < series[j].Date })
			stat := result[slug]
			stat.Daily = series
			result[slug] = stat
		}
	}

	// 6. Finalize conversion rates and enforce Pro gating on advanced fields.
	for slug, s := range shopsBySlug {
		stat := result[slug]
		stat.ConversionRate30d = computeConversionRate(stat.Views30d, stat.WhatsappClicks30d+stat.Bookings30d)
		if s.isPro() {
			stat.PrevConversionRate30d = computeConversionRate(stat.PrevViews30d, stat.PrevWhatsappClicks30d+stat.PrevBookings30d)
		} else {
			stat.PrevViews30d = 0
			stat.PrevProductViews30d = 0
			stat.PrevWhatsappClicks30d = 0
			stat.PrevBookings30d = 0
			stat.PrevOrders30d = 0
			stat.PrevConversionRate30d = 0
			stat.Daily = nil
			stat.Sources = nil
			stat.AdvancedLocked = true
		}
		if stat.TopItems == nil {
			stat.TopItems = []topItemStat{}
		}
		result[slug] = stat
	}
	return result
}
