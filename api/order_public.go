package main

import (
	"net/http"
	"time"

	"gorm.io/gorm"
)

type publicOrderDetail struct {
	Token            string        `json:"token"`
	Code             string        `json:"code"`
	Status           string        `json:"status"`
	ShopSlug         string        `json:"shopSlug"`
	ShopName         string        `json:"shopName"`
	ShopTheme        string        `json:"shopTheme"`
	ShopAccentColor  string        `json:"shopAccentColor"`
	ShopLocale       string        `json:"shopLocale"`
	ShopCurrency     string        `json:"shopCurrency"`
	ShopWhatsapp     string        `json:"shopWhatsapp"`
	ShopLogoURL      string        `json:"shopLogoUrl"`
	CustomerName     string        `json:"customerName"`
	Items            []orderItem   `json:"items"`
	SubtotalCents    int           `json:"subtotalCents"`
	DiscountCents    int           `json:"discountCents"`
	DeliveryFeeCents int           `json:"deliveryFeeCents"`
	TotalCents       int           `json:"totalCents"`
	DeliveryMethod   string        `json:"deliveryMethod"`
	DeliveryAddress  string        `json:"deliveryAddress"`
	PaymentMethod    string        `json:"paymentMethod"`
	CouponCode       string        `json:"couponCode"`
	Notes            string        `json:"notes"`
	CreatedAt        string        `json:"createdAt"`
	CanReview        bool          `json:"canReview"`
	Review           *publicReview `json:"review"`
}

func loadPublicOrder(db *gorm.DB, token string) (publicOrderDetail, shopOrder, error) {
	var detail publicOrderDetail
	var o shopOrder
	if !tokenPattern.MatchString(token) {
		return detail, o, gorm.ErrRecordNotFound
	}
	if err := db.Take(&o, "public_token = ?", token).Error; err != nil {
		return detail, o, err
	}
	var s shop
	if err := db.Omit("Products").Take(&s, "slug = ?", o.ShopSlug).Error; err != nil {
		return detail, o, err
	}
	review, err := findReview(db, "order", o.ID)
	if err != nil {
		return detail, o, err
	}
	return publicOrderDetail{
		Token:            token,
		Code:             o.Code,
		Status:           o.Status,
		ShopSlug:         s.Slug,
		ShopName:         s.Name,
		ShopTheme:        s.Theme,
		ShopAccentColor:  s.AccentColor,
		ShopLocale:       s.Locale,
		ShopCurrency:     s.Currency,
		ShopWhatsapp:     s.Whatsapp,
		ShopLogoURL:      s.LogoURL,
		CustomerName:     o.CustomerName,
		Items:            o.Items,
		SubtotalCents:    o.SubtotalCents,
		DiscountCents:    o.DiscountCents,
		DeliveryFeeCents: o.DeliveryFeeCents,
		TotalCents:       o.TotalCents,
		DeliveryMethod:   o.DeliveryMethod,
		DeliveryAddress:  o.DeliveryAddress,
		PaymentMethod:    o.PaymentMethod,
		CouponCode:       o.CouponCode,
		Notes:            o.Notes,
		CreatedAt:        o.CreatedAt.In(s.location()).Format(localMinute),
		CanReview:        o.Status == "delivered",
		Review:           review,
	}, o, nil
}

func orderReviewProduct(o shopOrder) string {
	slug := ""
	for _, item := range o.Items {
		if slug != "" && item.Slug != slug {
			return ""
		}
		slug = item.Slug
	}
	return slug
}

func publicOrderRoutes(mux *http.ServeMux, db *gorm.DB) {
	mux.HandleFunc("GET /api/orders/{token}", func(w http.ResponseWriter, r *http.Request) {
		detail, _, err := loadPublicOrder(db.WithContext(r.Context()), r.PathValue("token"))
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, detail)
	})

	mux.HandleFunc("POST /api/orders/{token}/review", func(w http.ResponseWriter, r *http.Request) {
		var input reviewInput
		if !readJSON(w, r, &input, 8*1024) {
			return
		}
		q := db.WithContext(r.Context())
		_, o, err := loadPublicOrder(q, r.PathValue("token"))
		if err != nil {
			writeError(w, err)
			return
		}
		if o.Status != "delivered" {
			writeError(w, validationError("Podés opinar cuando el pedido esté entregado"))
			return
		}
		if err := saveReview(q, o.ShopSlug, orderReviewProduct(o), "order", o.ID, o.CustomerName, input, time.Now()); err != nil {
			writeError(w, err)
			return
		}
		liveHub.publish(o.ShopSlug, "shop")
		detail, _, err := loadPublicOrder(q, r.PathValue("token"))
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, detail)
	})
}
