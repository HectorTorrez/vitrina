package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"log"
	"net/http"
	"net/mail"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"gorm.io/gorm"
)

const (
	slotStep            = 15 * time.Minute
	bookingLeadTime     = time.Hour
	bookingHorizonDays  = 60
	maxActivePerPhone   = 2
	maxWebBookingsHour  = 30
	maxBlocksPerDay     = 4
	localDate           = "2006-01-02"
	publicBookingSource = "web"
)

var (
	clockPattern = regexp.MustCompile(`^([01][0-9]|2[0-3]):[0-5][0-9]$`)
	tokenPattern = regexp.MustCompile(`^[a-f0-9]{16,64}$`)
	errSlotTaken = validationError("Ese horario ya no está disponible. Elegí otro.")
)

func newManageToken() string {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		panic(err)
	}
	return hex.EncodeToString(b[:])
}

func publicService(db *gorm.DB, shopSlug, serviceSlug string) (shop, product, error) {
	var s shop
	if !validSlug(shopSlug) || !validSlug(serviceSlug) {
		return s, product{}, gorm.ErrRecordNotFound
	}
	if err := db.Take(&s, "slug = ?", shopSlug).Error; err != nil {
		return s, product{}, err
	}
	p, err := bookableService(db, shopSlug, serviceSlug)
	return s, p, err
}

func cleanOptionalEmail(raw string) (string, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return "", nil
	}
	if len(trimmed) > 200 {
		return "", validationError("Indicá un correo electrónico válido")
	}
	addr, err := mail.ParseAddress(trimmed)
	if err != nil || addr.Address != trimmed || !strings.Contains(addr.Address, "@") {
		return "", validationError("Indicá un correo electrónico válido")
	}
	return strings.ToLower(addr.Address), nil
}

type publicBookingInput struct {
	Service  string `json:"service"`
	StaffID  string `json:"staffId"`
	StartsAt string `json:"startsAt"`
	Customer string `json:"customer"`
	Phone    string `json:"phone"`
	Email    string `json:"email"`
	Notes    string `json:"notes"`
}

type publicBookingResult struct {
	Service     string `json:"service"`
	StartsAt    string `json:"startsAt"`
	EndsAt      string `json:"endsAt"`
	StaffName   string `json:"staffName,omitempty"`
	ManageToken string `json:"manageToken"`
}

type publicBookingDetail struct {
	Token             string        `json:"token"`
	ShopSlug          string        `json:"shopSlug"`
	ShopName          string        `json:"shopName"`
	ShopTheme         string        `json:"shopTheme"`
	ShopTimezone      string        `json:"shopTimezone"`
	ShopLocale        string        `json:"shopLocale"`
	ShopWhatsapp      string        `json:"shopWhatsapp"`
	ServiceSlug       string        `json:"serviceSlug"`
	ServiceName       string        `json:"serviceName"`
	DurationMinutes   int           `json:"durationMinutes"`
	StaffID           string        `json:"staffId,omitempty"`
	StaffName         string        `json:"staffName,omitempty"`
	EligibleStaff     []staffMember `json:"eligibleStaff"`
	Customer          string        `json:"customer"`
	Phone             string        `json:"phone"`
	Email             string        `json:"email,omitempty"`
	Notes             string        `json:"notes,omitempty"`
	StartsAt          string        `json:"startsAt"`
	EndsAt            string        `json:"endsAt"`
	Cancelled         bool          `json:"cancelled"`
	CanCancel         bool          `json:"canCancel"`
	CanReschedule     bool          `json:"canReschedule"`
	CancelNoticeHours int           `json:"cancelNoticeHours"`
	HorizonDays       int           `json:"horizonDays"`
	CanReview         bool          `json:"canReview"`
	Review            *publicReview `json:"review"`
}

func bookPublic(db *gorm.DB, shopSlug string, input publicBookingInput, now time.Time) (reservation, product, shop, error) {
	var r reservation
	var service product
	var s shop
	customer, err := cleanCustomer(input.Customer)
	if err != nil {
		return r, service, s, err
	}
	phone, ok := normalizePhone(input.Phone)
	if !ok {
		return r, service, s, validationError("Indicá un teléfono válido, con código de país")
	}
	email, err := cleanOptionalEmail(input.Email)
	if err != nil {
		return r, service, s, err
	}
	notes := strings.TrimSpace(input.Notes)
	if utf8.RuneCountInString(notes) > 300 {
		return r, service, s, validationError("Las notas pueden tener hasta 300 caracteres")
	}
	err = withShopAgenda(db, shopSlug, func(tx *gorm.DB) error {
		s, service, err = publicService(tx, shopSlug, input.Service)
		if err != nil {
			return err
		}
		loc := s.location()
		start, err := time.ParseInLocation(localMinute, input.StartsAt, loc)
		if err != nil {
			return validationError("Elegí un horario válido")
		}
		if _, err := bookableDate(start.Format(localDate), now, loc, s.bookingHorizonDays()); err != nil {
			return err
		}
		var recent, active int64
		if err := tx.Model(&reservation{}).Where("shop_slug = ? AND source = ? AND created_at > ?", shopSlug, publicBookingSource, now.Add(-time.Hour)).Count(&recent).Error; err != nil {
			return err
		}
		if recent >= maxWebBookingsHour {
			return validationError("La agenda recibió muchas reservas. Intentá de nuevo más tarde o escribí al negocio.")
		}
		phones := []string{phone}
		if len(phone) == 11 && strings.HasPrefix(phone, "503") {
			phones = append(phones, phone[3:])
		}
		if err := tx.Model(&reservation{}).Where("shop_slug = ? AND phone IN ? AND cancelled_at IS NULL AND starts_at > ?", shopSlug, phones, now).Count(&active).Error; err != nil {
			return err
		}
		if active >= maxActivePerPhone {
			return validationError("Ya tenés citas pendientes en este negocio. Escribiles para cambiarlas.")
		}
		assigned, available, err := pickAvailableStaff(tx, s, service, start, strings.TrimSpace(input.StaffID), 0, now)
		if err != nil {
			return err
		}
		if !available {
			return errSlotTaken
		}
		token := newManageToken()
		r = reservation{
			ShopSlug: shopSlug, ServiceSlug: service.Slug, StaffID: assigned.ID,
			Customer: customer, Phone: phone, Email: email, Notes: notes,
			Source: publicBookingSource, ManageToken: &token,
			StartsAt: start, EndsAt: start.Add(time.Duration(service.DurationMinutes) * time.Minute),
		}
		return tx.Create(&r).Error
	})
	return r, service, s, err
}

func loadPublicBookingByToken(db *gorm.DB, token string, now time.Time) (publicBookingDetail, error) {
	var detail publicBookingDetail
	if !tokenPattern.MatchString(token) {
		return detail, gorm.ErrRecordNotFound
	}
	var r reservation
	if err := db.Take(&r, "manage_token = ?", token).Error; err != nil {
		return detail, err
	}
	var s shop
	if err := db.Take(&s, "slug = ?", r.ShopSlug).Error; err != nil {
		return detail, err
	}
	var service product
	_ = db.Take(&service, "shop_slug = ? AND slug = ?", r.ShopSlug, r.ServiceSlug).Error
	loc := s.location()
	canModify := r.CancelledAt == nil && r.StartsAt.After(now.Add(s.cancelNotice()))
	eligible := s.activeStaffForService(r.ServiceSlug)
	if eligible == nil {
		eligible = []staffMember{}
	}
	svcName := service.Name
	if svcName == "" {
		svcName = r.ServiceSlug
	}
	dur := service.DurationMinutes
	if dur <= 0 {
		dur = int(r.EndsAt.Sub(r.StartsAt).Minutes())
	}
	review, err := findReview(db, "booking", r.ID)
	if err != nil {
		return detail, err
	}
	return publicBookingDetail{
		Token:             token,
		ShopSlug:          s.Slug,
		ShopName:          s.Name,
		ShopTheme:         s.Theme,
		ShopTimezone:      s.Timezone,
		ShopLocale:        s.Locale,
		ShopWhatsapp:      s.Whatsapp,
		ServiceSlug:       r.ServiceSlug,
		ServiceName:       svcName,
		DurationMinutes:   dur,
		StaffID:           r.StaffID,
		StaffName:         s.staffName(r.StaffID),
		EligibleStaff:     eligible,
		Customer:          r.Customer,
		Phone:             r.Phone,
		Email:             r.Email,
		Notes:             r.Notes,
		StartsAt:          r.StartsAt.In(loc).Format(localMinute),
		EndsAt:            r.EndsAt.In(loc).Format(localMinute),
		Cancelled:         r.CancelledAt != nil,
		CanCancel:         canModify,
		CanReschedule:     canModify && service.Slug != "" && service.Available && !service.Hidden,
		CancelNoticeHours: s.BookingConfig.CancelNoticeHours,
		HorizonDays:       s.bookingHorizonDays(),
		CanReview:         r.CancelledAt == nil && !r.EndsAt.After(now),
		Review:            review,
	}, nil
}

func cancelPublicBooking(db *gorm.DB, token string, now time.Time) (reservation, product, shop, error) {
	var r reservation
	var service product
	var s shop
	if !tokenPattern.MatchString(token) {
		return r, service, s, gorm.ErrRecordNotFound
	}
	if err := db.Take(&r, "manage_token = ?", token).Error; err != nil {
		return r, service, s, err
	}
	err := withShopAgenda(db, r.ShopSlug, func(tx *gorm.DB) error {
		if err := tx.Take(&r, "manage_token = ?", token).Error; err != nil {
			return err
		}
		if err := tx.Take(&s, "slug = ?", r.ShopSlug).Error; err != nil {
			return err
		}
		_ = tx.Take(&service, "shop_slug = ? AND slug = ?", r.ShopSlug, r.ServiceSlug).Error
		if r.CancelledAt != nil {
			return validationError("Esta cita ya fue cancelada")
		}
		if !r.StartsAt.After(now.Add(s.cancelNotice())) {
			if s.BookingConfig.CancelNoticeHours > 0 {
				return validationError(fmt.Sprintf("Solo podés cancelar con al menos %d horas de anticipación. Escribí al negocio.", s.BookingConfig.CancelNoticeHours))
			}
			return validationError("Solo podés cancelar citas futuras")
		}
		r.CancelledAt = &now
		return tx.Model(&r).Update("cancelled_at", now).Error
	})
	return r, service, s, err
}

func reschedulePublicBooking(db *gorm.DB, token, newStartsAt, preferredStaffID string, now time.Time) (reservation, product, shop, error) {
	var r reservation
	var service product
	var s shop
	if !tokenPattern.MatchString(token) {
		return r, service, s, gorm.ErrRecordNotFound
	}
	if err := db.Take(&r, "manage_token = ?", token).Error; err != nil {
		return r, service, s, err
	}
	err := withShopAgenda(db, r.ShopSlug, func(tx *gorm.DB) error {
		if err := tx.Take(&r, "manage_token = ?", token).Error; err != nil {
			return err
		}
		if err := tx.Take(&s, "slug = ?", r.ShopSlug).Error; err != nil {
			return err
		}
		if r.CancelledAt != nil {
			return validationError("Esta cita ya fue cancelada")
		}
		if !r.StartsAt.After(now.Add(s.cancelNotice())) {
			if s.BookingConfig.CancelNoticeHours > 0 {
				return validationError(fmt.Sprintf("Solo podés reprogramar con al menos %d horas de anticipación. Escribí al negocio.", s.BookingConfig.CancelNoticeHours))
			}
			return validationError("Solo podés reprogramar citas futuras")
		}
		var err error
		service, err = bookableService(tx, r.ShopSlug, r.ServiceSlug)
		if err != nil {
			return err
		}
		loc := s.location()
		start, err := time.ParseInLocation(localMinute, newStartsAt, loc)
		if err != nil {
			return validationError("Elegí un horario válido")
		}
		if _, err := bookableDate(start.Format(localDate), now, loc, s.bookingHorizonDays()); err != nil {
			return err
		}
		assigned, available, err := pickAvailableStaff(tx, s, service, start, strings.TrimSpace(preferredStaffID), r.ID, now)
		if err != nil {
			return err
		}
		if !available {
			return errSlotTaken
		}
		r.StartsAt = start
		r.EndsAt = start.Add(time.Duration(service.DurationMinutes) * time.Minute)
		r.StaffID = assigned.ID
		r.Reminder1SentAt = nil
		r.Reminder2SentAt = nil
		return tx.Model(&r).Select("starts_at", "ends_at", "staff_id", "reminder1_sent_at", "reminder2_sent_at").Updates(&r).Error
	})
	return r, service, s, err
}

func publicBookingRoutes(mux *http.ServeMux, db *gorm.DB, delivery *resendDelivery) {
	mux.HandleFunc("GET /api/shops/{slug}/slots", func(w http.ResponseWriter, r *http.Request) {
		q := db.WithContext(r.Context())
		s, service, err := publicService(q, r.PathValue("slug"), r.URL.Query().Get("service"))
		if err != nil {
			writeError(w, err)
			return
		}
		now := time.Now()
		date, err := bookableDate(r.URL.Query().Get("date"), now, s.location(), s.bookingHorizonDays())
		if err != nil {
			writeError(w, err)
			return
		}
		var excludeID uint
		if tok := strings.TrimSpace(r.URL.Query().Get("excludeToken")); tokenPattern.MatchString(tok) {
			var existing reservation
			if q.Select("id").Take(&existing, "manage_token = ? AND shop_slug = ?", tok, s.Slug).Error == nil {
				excludeID = existing.ID
			}
		}
		slots, err := openSlots(q, s, service, date, now, strings.TrimSpace(r.URL.Query().Get("staff")), excludeID)
		if err != nil {
			writeError(w, err)
			return
		}
		list := make([]string, 0, len(slots))
		for _, slot := range slots {
			list = append(list, slot.Format("15:04"))
		}
		writeJSON(w, http.StatusOK, map[string]any{"slots": list, "full": len(list) == 0 && dayIsOpen(s, service, date)})
	})

	notify := make(chan struct{}, 8)
	sendAsync := func(label string, fn func(ctx context.Context) error) {
		if delivery == nil {
			return
		}
		select {
		case notify <- struct{}{}:
			go func() {
				defer func() { <-notify }()
				ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
				defer cancel()
				if err := fn(ctx); err != nil {
					log.Printf("%s: %v", label, err)
				}
			}()
		default:
			log.Printf("%s omitido: demasiados envíos en curso", label)
		}
	}

	mux.HandleFunc("POST /api/shops/{slug}/bookings", func(w http.ResponseWriter, r *http.Request) {
		var input publicBookingInput
		if !readJSON(w, r, &input, 4096) {
			return
		}
		booking, service, bookedShop, err := bookPublic(db.WithContext(r.Context()), r.PathValue("slug"), input, time.Now())
		if err != nil {
			writeError(w, err)
			return
		}
		liveHub.publish(bookedShop.Slug, "bookings")
		locale := requestLocale(r)
		sendAsync(fmt.Sprintf("No se pudo avisar la reserva %d", booking.ID), func(ctx context.Context) error {
			if err := notifyNewBooking(ctx, db, delivery, booking, service, bookedShop, locale); err != nil {
				log.Printf("No se pudo avisar al negocio la reserva %d: %v", booking.ID, err)
			}
			if booking.Email != "" {
				return notifyCustomerBooking(ctx, delivery, booking, service, bookedShop, locale, "created")
			}
			return nil
		})
		loc := bookedShop.location()
		token := ""
		if booking.ManageToken != nil {
			token = *booking.ManageToken
		}
		writeJSON(w, http.StatusCreated, publicBookingResult{
			Service:     service.Name,
			StartsAt:    booking.StartsAt.In(loc).Format(localMinute),
			EndsAt:      booking.EndsAt.In(loc).Format(localMinute),
			StaffName:   bookedShop.staffName(booking.StaffID),
			ManageToken: token,
		})
	})

	mux.HandleFunc("GET /api/bookings/{token}", func(w http.ResponseWriter, r *http.Request) {
		detail, err := loadPublicBookingByToken(db.WithContext(r.Context()), r.PathValue("token"), time.Now())
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, detail)
	})

	mux.HandleFunc("POST /api/bookings/{token}/cancel", func(w http.ResponseWriter, r *http.Request) {
		booking, service, bookedShop, err := cancelPublicBooking(db.WithContext(r.Context()), r.PathValue("token"), time.Now())
		if err != nil {
			writeError(w, err)
			return
		}
		liveHub.publish(bookedShop.Slug, "bookings")
		locale := requestLocale(r)
		sendAsync(fmt.Sprintf("No se pudo avisar cancelación %d", booking.ID), func(ctx context.Context) error {
			_ = notifyBookingChange(ctx, db, delivery, booking, service, bookedShop, locale, "cancelled")
			if booking.Email != "" {
				return notifyCustomerBooking(ctx, delivery, booking, service, bookedShop, locale, "cancelled")
			}
			return nil
		})
		detail, err := loadPublicBookingByToken(db.WithContext(r.Context()), r.PathValue("token"), time.Now())
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, detail)
	})

	mux.HandleFunc("POST /api/bookings/{token}/reschedule", func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			StartsAt string `json:"startsAt"`
			StaffID  string `json:"staffId"`
		}
		if !readJSON(w, r, &input, 1024) {
			return
		}
		booking, service, bookedShop, err := reschedulePublicBooking(db.WithContext(r.Context()), r.PathValue("token"), input.StartsAt, input.StaffID, time.Now())
		if err != nil {
			writeError(w, err)
			return
		}
		liveHub.publish(bookedShop.Slug, "bookings")
		locale := requestLocale(r)
		sendAsync(fmt.Sprintf("No se pudo avisar reprogramación %d", booking.ID), func(ctx context.Context) error {
			_ = notifyBookingChange(ctx, db, delivery, booking, service, bookedShop, locale, "rescheduled")
			if booking.Email != "" {
				return notifyCustomerBooking(ctx, delivery, booking, service, bookedShop, locale, "rescheduled")
			}
			return nil
		})
		detail, err := loadPublicBookingByToken(db.WithContext(r.Context()), r.PathValue("token"), time.Now())
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, detail)
	})
}
