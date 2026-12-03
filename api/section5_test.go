package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"
)

func TestReviewAuthor(t *testing.T) {
	for in, want := range map[string]string{"Ana María López": "Ana M.", "  luis ": "luis", "": "", "María de la O": "María D.", "Ana 2do": "Ana D."} {
		if got := reviewAuthor(in); got != want {
			t.Errorf("reviewAuthor(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestOrderPageReviewsAndWaitlist(t *testing.T) {
	db := testDB(t)
	suffix := strings.ToLower(rand.Text())
	owner := "owner-s5-" + suffix + "@example.com"
	shopSlug := "s5-" + suffix
	stock := 0
	if err := ensureSeller(db, owner); err != nil {
		t.Fatal(err)
	}
	db.Create(&shop{Slug: shopSlug, Name: "Tienda S5", Theme: "costa", Timezone: "America/El_Salvador"})
	db.Create(&shopMembership{SellerEmail: owner, ShopSlug: shopSlug})
	db.Create(&product{ShopSlug: shopSlug, Slug: "taza", Name: "Taza", Kind: "product", PriceCents: 1000, Available: true, Options: []option{}})
	db.Create(&product{ShopSlug: shopSlug, Slug: "plato", Name: "Plato", Kind: "product", PriceCents: 500, Available: true, Stock: &stock, Options: []option{}})
	t.Cleanup(func() {
		db.Where("shop_slug = ?", shopSlug).Delete(&shopReview{})
		db.Where("shop_slug = ?", shopSlug).Delete(&waitlistEntry{})
		db.Where("shop_slug = ?", shopSlug).Delete(&shopOrder{})
		db.Where("shop_slug = ?", shopSlug).Delete(&product{})
		db.Where("shop_slug = ?", shopSlug).Delete(&shopMembership{})
		db.Where("slug = ?", shopSlug).Delete(&shop{})
		db.Where("email = ?", owner).Delete(&seller{})
	})
	session := sessionPrefix + rand.Text()
	db.Create(&sellerSession{TokenHash: tokenHash(session), SellerEmail: owner, ExpiresAt: time.Now().Add(time.Hour)})

	mux := http.NewServeMux()
	panelRoutes(mux, db)
	orderRoutes(mux, db)
	publicOrderRoutes(mux, db)
	catalogRoutes(mux, db)
	waitlistRoutes(mux, db)

	call := func(method, path string, payload any, want int, auth bool) []byte {
		t.Helper()
		var body []byte
		if payload != nil {
			body, _ = json.Marshal(payload)
		}
		r := httptest.NewRequest(method, path, bytes.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		if auth {
			r.AddCookie(&http.Cookie{Name: sessionCookie, Value: session})
		}
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s %s: got %d, want %d: %s", method, path, w.Code, want, w.Body.String())
		}
		return w.Body.Bytes()
	}

	var created struct {
		ID    uint
		Code  string
		Token string
	}
	json.Unmarshal(call("POST", "/api/shops/"+shopSlug+"/orders", map[string]any{
		"customerName": "Ana María López", "customerPhone": "+50370000000",
		"items": []map[string]any{{"slug": "taza", "quantity": 2}},
	}, 201, false), &created)
	if !tokenPattern.MatchString(created.Token) {
		t.Fatalf("order token: %q", created.Token)
	}
	var page publicOrderDetail
	json.Unmarshal(call("GET", "/api/orders/"+created.Token, nil, 200, false), &page)
	if page.Code != created.Code || page.TotalCents != 2000 || page.ShopName != "Tienda S5" || page.CanReview {
		t.Fatalf("order page: %+v", page)
	}
	if strings.Contains(string(call("GET", "/api/orders/"+created.Token, nil, 200, false)), "70000000") {
		t.Fatal("the order page must not expose the phone number")
	}
	call("GET", "/api/orders/"+strings.Repeat("a", 32), nil, 404, false)

	call("POST", "/api/orders/"+created.Token+"/review", reviewInput{Rating: 5}, 400, false)
	call("POST", "/api/panel", panelInput{Action: "estado-pedido", ShopSlug: shopSlug, OrderID: created.ID, OrderStatus: "delivered"}, 204, true)
	call("POST", "/api/orders/"+created.Token+"/review", reviewInput{Rating: 9}, 400, false)
	json.Unmarshal(call("POST", "/api/orders/"+created.Token+"/review", reviewInput{Rating: 4, Comment: " Muy linda "}, 200, false), &page)
	if page.Review == nil || page.Review.Rating != 4 || page.Review.Author != "Ana M." || page.Review.ProductSlug != "taza" {
		t.Fatalf("review: %+v", page.Review)
	}
	call("POST", "/api/orders/"+created.Token+"/review", reviewInput{Rating: 5, Comment: "Excelente"}, 200, false)

	var storefront struct {
		Reviews reviewSummary
	}
	json.Unmarshal(call("GET", "/api/shops/"+shopSlug, nil, 200, false), &storefront)
	if storefront.Reviews.Count != 1 || storefront.Reviews.Average != 5 || storefront.Reviews.ByProduct["taza"].Count != 1 || storefront.Reviews.Items[0].Comment != "Excelente" {
		t.Fatalf("summary: %+v", storefront.Reviews)
	}

	var panel panelAccess
	json.Unmarshal(call("GET", "/api/panel", nil, 200, true), &panel)
	reviews := panel.Shops[0].Reviews
	if len(reviews) != 1 {
		t.Fatalf("panel reviews: %+v", reviews)
	}
	call("POST", "/api/panel", panelInput{Action: "visibilidad-resena", ShopSlug: shopSlug, ReviewID: reviews[0].ID, ReviewHide: true}, 204, true)
	json.Unmarshal(call("GET", "/api/shops/"+shopSlug, nil, 200, false), &storefront)
	if storefront.Reviews.Count != 0 {
		t.Fatalf("hidden review still public: %+v", storefront.Reviews)
	}

	previous := emailDelivery
	t.Cleanup(func() { emailDelivery = previous })
	emailDelivery = nil
	call("POST", "/api/shops/"+shopSlug+"/waitlist", map[string]string{"product": "plato", "email": "a@example.com"}, 503, false)
	var sentTo []string
	emailDelivery = &resendDelivery{key: "k", from: "Vitrina <a@vitrina.example>", origin: url.URL{Scheme: "https", Host: "vitrina.example"},
		client: &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
			var body struct{ To []string }
			json.NewDecoder(r.Body).Decode(&body)
			sentTo = append(sentTo, body.To...)
			return &http.Response{StatusCode: 200, Body: http.NoBody}, nil
		})}}
	call("POST", "/api/shops/"+shopSlug+"/waitlist", map[string]string{"product": "taza", "email": "a@example.com"}, 400, false)
	call("POST", "/api/shops/"+shopSlug+"/waitlist", map[string]string{"product": "plato", "email": "no"}, 400, false)
	call("POST", "/api/shops/"+shopSlug+"/waitlist", map[string]string{"product": "plato", "email": "Cliente@Example.com"}, 204, false)
	call("POST", "/api/shops/"+shopSlug+"/waitlist", map[string]string{"product": "plato", "email": "cliente@example.com"}, 204, false)
	json.Unmarshal(call("GET", "/api/panel", nil, 200, true), &panel)
	if panel.Shops[0].Waitlist["plato"] != 1 {
		t.Fatalf("waitlist count: %+v", panel.Shops[0].Waitlist)
	}

	ctx := context.Background()
	if n, err := processWaitlist(ctx, db, emailDelivery, time.Now()); err != nil || n != 0 {
		t.Fatalf("still sold out: %d %v", n, err)
	}
	db.Model(&product{}).Where("shop_slug = ? AND slug = ?", shopSlug, "plato").Update("stock", 3)
	if n, err := processWaitlist(ctx, db, emailDelivery, time.Now()); err != nil || n != 1 || len(sentTo) != 1 || sentTo[0] != "cliente@example.com" {
		t.Fatalf("restock notice: %d %v %v", n, err, sentTo)
	}
	if n, _ := processWaitlist(ctx, db, emailDelivery, time.Now()); n != 0 {
		t.Fatal("a person must be told only once")
	}
}
