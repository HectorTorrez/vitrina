package main

import (
	"context"
	"fmt"
	"strconv"
	"time"

	"gorm.io/gorm"
)

func resolveEmailLocale(s shop, fallback string) string {
	if s.Locale == "en" || s.Locale == "es" {
		return s.Locale
	}
	if fallback == "en" {
		return "en"
	}
	return "es"
}

func bookingEmailContent(booking reservation, service product, s shop, panelURL, locale string) (subject, text string) {
	locale = resolveEmailLocale(s, locale)
	loc := s.location()
	tz := s.Timezone
	if tz == "" {
		tz = "America/El_Salvador"
	}
	when := booking.StartsAt.In(loc).Format("02/01/2006 15:04")
	staffName := s.staffName(booking.StaffID)
	if locale == "en" {
		subject = "New booking: " + service.Name + " · " + when
		text = "New booking received from your online store.\n\n" +
			"Service: " + service.Name + "\n"
		if staffName != "" {
			text += "Specialist: " + staffName + "\n"
		}
		text += "Date: " + when + " (" + tz + ")\n" +
			"Customer: " + booking.Customer + "\n" +
			"Phone: +" + booking.Phone + "\n"
		if booking.Email != "" {
			text += "Email: " + booking.Email + "\n"
		}
		if booking.Notes != "" {
			text += "Notes: " + booking.Notes + "\n"
		}
		text += "\nReview or cancel it at " + panelURL
		return subject, text
	}
	subject = "Nueva cita: " + service.Name + " · " + when
	text = "Nueva cita reservada desde la tienda en línea.\n\n" +
		"Servicio: " + service.Name + "\n"
	if staffName != "" {
		text += "Especialista: " + staffName + "\n"
	}
	text += "Fecha: " + when + " (" + tz + ")\n" +
		"Cliente: " + booking.Customer + "\n" +
		"Teléfono: +" + booking.Phone + "\n"
	if booking.Email != "" {
		text += "Correo: " + booking.Email + "\n"
	}
	if booking.Notes != "" {
		text += "Notas: " + booking.Notes + "\n"
	}
	text += "\nRevisala o cancelala en " + panelURL
	return subject, text
}

func customerBookingEmailContent(booking reservation, service product, s shop, manageURL, locale, kind string) (subject, text string) {
	locale = resolveEmailLocale(s, locale)
	loc := s.location()
	tz := s.Timezone
	if tz == "" {
		tz = "America/El_Salvador"
	}
	when := booking.StartsAt.In(loc).Format("02/01/2006 15:04")
	staffName := s.staffName(booking.StaffID)
	svcName := service.Name
	if svcName == "" {
		svcName = booking.ServiceSlug
	}
	if locale == "en" {
		switch kind {
		case "cancelled":
			subject = "Booking cancelled: " + svcName + " · " + s.Name
			text = "Your appointment with " + s.Name + " has been cancelled.\n\n"
		case "rescheduled":
			subject = "Booking rescheduled: " + svcName + " · " + when
			text = "Your appointment with " + s.Name + " has been rescheduled.\n\n"
		default:
			subject = "Booking confirmed: " + svcName + " · " + when
			text = "Your appointment with " + s.Name + " is confirmed.\n\n"
		}
		text += "Service: " + svcName + "\n"
		if staffName != "" {
			text += "Specialist: " + staffName + "\n"
		}
		text += "Date: " + when + " (" + tz + ")\n"
		if manageURL != "" && kind != "cancelled" {
			text += "\nView, reschedule, or cancel your appointment:\n" + manageURL
		}
		return subject, text
	}
	switch kind {
	case "cancelled":
		subject = "Cita cancelada: " + svcName + " · " + s.Name
		text = "Tu cita en " + s.Name + " ha sido cancelada.\n\n"
	case "rescheduled":
		subject = "Cita reprogramada: " + svcName + " · " + when
		text = "Tu cita en " + s.Name + " ha sido reprogramada.\n\n"
	default:
		subject = "Cita confirmada: " + svcName + " · " + when
		text = "Tu cita en " + s.Name + " está confirmada.\n\n"
	}
	text += "Servicio: " + svcName + "\n"
	if staffName != "" {
		text += "Especialista: " + staffName + "\n"
	}
	text += "Fecha: " + when + " (" + tz + ")\n"
	if manageURL != "" && kind != "cancelled" {
		text += "\nConsultá, reprogramá o cancelá tu cita aquí:\n" + manageURL
	}
	return subject, text
}

func manageBookingURL(delivery *resendDelivery, booking reservation) string {
	if delivery == nil || booking.ManageToken == nil || *booking.ManageToken == "" {
		return ""
	}
	u := delivery.origin
	u.Path = "/cita/" + *booking.ManageToken
	return u.String()
}

func notifyNewBooking(ctx context.Context, db *gorm.DB, delivery *resendDelivery, booking reservation, service product, s shop, locale string) error {
	var emails []string
	if err := db.WithContext(ctx).Model(&shopMembership{}).Where("shop_slug = ?", booking.ShopSlug).Pluck("seller_email", &emails).Error; err != nil {
		return err
	}
	if len(emails) == 0 {
		return nil
	}
	panel := delivery.origin
	panel.Path = "/panel"
	subject, text := bookingEmailContent(booking, service, s, panel.String(), locale)
	return delivery.send(ctx, emails, subject, text, "vitrina-booking/"+booking.ShopSlug+"/"+strconv.FormatUint(uint64(booking.ID), 10))
}

func notifyCustomerBooking(ctx context.Context, delivery *resendDelivery, booking reservation, service product, s shop, locale, kind string) error {
	if booking.Email == "" {
		return nil
	}
	subject, text := customerBookingEmailContent(booking, service, s, manageBookingURL(delivery, booking), locale, kind)
	key := fmt.Sprintf("vitrina-customer-booking/%s/%d/%s/%d", booking.ShopSlug, booking.ID, kind, booking.StartsAt.Unix())
	return delivery.send(ctx, []string{booking.Email}, subject, text, key)
}

func notifyBookingChange(ctx context.Context, db *gorm.DB, delivery *resendDelivery, booking reservation, service product, s shop, locale, kind string) error {
	var emails []string
	if err := db.WithContext(ctx).Model(&shopMembership{}).Where("shop_slug = ?", booking.ShopSlug).Pluck("seller_email", &emails).Error; err != nil {
		return err
	}
	if len(emails) == 0 {
		return nil
	}
	locale = resolveEmailLocale(s, locale)
	loc := s.location()
	when := booking.StartsAt.In(loc).Format("02/01/2006 15:04")
	svcName := service.Name
	if svcName == "" {
		svcName = booking.ServiceSlug
	}
	panel := delivery.origin
	panel.Path = "/panel"
	var subject, text string
	if locale == "en" {
		if kind == "cancelled" {
			subject = "Booking cancelled by customer: " + svcName + " · " + when
			text = booking.Customer + " cancelled their appointment for " + svcName + " (" + when + ").\n\nView agenda: " + panel.String()
		} else {
			subject = "Booking rescheduled by customer: " + svcName + " · " + when
			text = booking.Customer + " rescheduled their appointment for " + svcName + " to " + when + ".\n\nView agenda: " + panel.String()
		}
	} else {
		if kind == "cancelled" {
			subject = "Cita cancelada por cliente: " + svcName + " · " + when
			text = booking.Customer + " canceló su cita de " + svcName + " (" + when + ").\n\nVer agenda: " + panel.String()
		} else {
			subject = "Cita reprogramada por cliente: " + svcName + " · " + when
			text = booking.Customer + " reprogramó su cita de " + svcName + " para el " + when + ".\n\nVer agenda: " + panel.String()
		}
	}
	key := fmt.Sprintf("vitrina-booking-change/%s/%d/%s/%d", booking.ShopSlug, booking.ID, kind, time.Now().Unix()/60)
	return delivery.send(ctx, emails, subject, text, key)
}
