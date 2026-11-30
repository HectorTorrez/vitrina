package main

import (
	"bytes"
	"crypto/rand"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestTemplatesAndAnalyticsHelpers(t *testing.T) {
	if !validTemplate("") || !validTemplate("nails") || !validTemplate("bakery") || !validTemplate("clothing") || !validTemplate("cafe") {
		t.Fatal("expected built-in templates to be valid")
	}
	if validTemplate("unknown") {
		t.Fatal("expected unknown template to be invalid")
	}
	s := shop{Slug: "demo-nails", Name: "Demo Nails", Theme: "costa"}
	items := applyShopTemplate(&s, "nails")
	if s.Theme != "rosa" || len(s.Hours) != 7 || len(items) < 3 {
		t.Fatalf("unexpected template result: theme=%q hours=%d items=%d", s.Theme, len(s.Hours), len(items))
	}
	for _, it := range items {
		if it.ShopSlug != "demo-nails" {
			t.Fatalf("expected item shop_slug to be set, got %q", it.ShopSlug)
		}
	}

	if got := cleanEventSource("  Instagram "); got != "instagram" {
		t.Fatalf("expected instagram, got %q", got)
	}
	if got := cleanEventSource("bad source!!!"); got != "direct" {
		t.Fatalf("expected direct for invalid source, got %q", got)
	}
	if got := computeConversionRate(0, 5); got != 0 {
		t.Fatalf("expected 0 conversion rate for 0 views, got %v", got)
	}
	if got := computeConversionRate(40, 6); got != 15 {
		t.Fatalf("expected 15%% conversion rate, got %v", got)
	}
}

func TestRBACHelpers(t *testing.T) {
	if !canPerformPanelAction("owner", "editar-tienda") || !canPerformPanelAction("owner", "invitar-miembro") || !canPerformPanelAction("owner", "cambiar-plan") {
		t.Fatal("owner should be allowed all actions")
	}
	if !canPerformPanelAction("editor", "crear-item") || !canPerformPanelAction("editor", "importar-items") || !canPerformPanelAction("editor", "agendar") || !canPerformPanelAction("editor", "estado-pedido") {
		t.Fatal("editor should be allowed catalog, orders, and agenda")
	}
	if canPerformPanelAction("editor", "editar-tienda") || canPerformPanelAction("editor", "invitar-miembro") || canPerformPanelAction("editor", "cambiar-plan") {
		t.Fatal("editor should not be allowed shop profile, team, or plan changes")
	}
	if !canPerformPanelAction("staff", "agendar") || !canPerformPanelAction("staff", "estado-pedido") {
		t.Fatal("staff should be allowed agenda and order status")
	}
	if canPerformPanelAction("staff", "crear-item") || canPerformPanelAction("staff", "editar-tienda") || canPerformPanelAction("staff", "crear-cupon") {
		t.Fatal("staff should not be allowed catalog, coupons, or shop profile")
	}
}

func TestSection4TeamImportAnalyticsAndProPlan(t *testing.T) {
	db := testDB(t)
	suffix := strings.ToLower(rand.Text())
	operator := "op4-" + suffix + "@example.com"
	owner := "own4-" + suffix + "@example.com"
	editor := "ed4-" + suffix + "@example.com"
	staff := "st4-" + suffix + "@example.com"
	slug := "s4-" + suffix
	if err := grantOperator(db, operator); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		db.Where("shop_slug = ?", slug).Delete(&shopEvent{})
		db.Where("shop_slug = ?", slug).Delete(&shopOrder{})
		db.Where("shop_slug = ?", slug).Delete(&reservation{})
		db.Where("shop_slug = ?", slug).Delete(&product{})
		db.Where("slug = ?", slug).Delete(&shop{})
		db.Where("email IN ?", []string{operator, owner, editor, staff}).Delete(&seller{})
	})
	login := func(email string) string {
		t.Helper()
		token := sessionPrefix + rand.Text()
		if err := db.Create(&sellerSession{
			TokenHash: tokenHash(token), SellerEmail: email, ExpiresAt: time.Now().Add(time.Hour),
		}).Error; err != nil {
			t.Fatal(err)
		}
		return token
	}
	mux := http.NewServeMux()
	panelRoutes(mux, db)
	analyticsRoutes(mux, db)
	postPanel := func(token string, input panelInput, want int) {
		t.Helper()
		body, _ := json.Marshal(input)
		r := httptest.NewRequest(http.MethodPost, "/api/panel", bytes.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		r.AddCookie(&http.Cookie{Name: sessionCookie, Value: token})
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("action %s: got %d, want %d: %s", input.Action, w.Code, want, w.Body.String())
		}
	}
	load := func(token string) panelAccess {
		t.Helper()
		r := httptest.NewRequest(http.MethodGet, "/api/panel", nil)
		r.AddCookie(&http.Cookie{Name: sessionCookie, Value: token})
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != 200 {
			t.Fatalf("GET /api/panel: got %d: %s", w.Code, w.Body.String())
		}
		var out panelAccess
		if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		return out
	}

	opToken := login(operator)
	// 1. Create shop with bakery template.
	postPanel(opToken, panelInput{
		Action: "crear-tienda", ShopSlug: slug, Email: owner, Template: "bakery",
		Profile: shop{Name: "Horno Demo", Theme: "costa"},
	}, 204)
	ownerToken := login(owner)
	p := load(ownerToken)
	if len(p.Shops) != 1 || p.Shops[0].Theme != "arena" || len(p.Shops[0].Products) < 4 {
		t.Fatalf("expected bakery template applied, got theme=%q items=%d", p.Shops[0].Theme, len(p.Shops[0].Products))
	}

	// 2. Bulk import items with duplicate slug deduplication.
	postPanel(ownerToken, panelInput{
		Action: "importar-items", ShopSlug: slug,
		Items: []product{
			{Slug: "pastel-zanahoria", Name: "Pastel de zanahoria mini", Kind: "product", PriceCents: 1200, Available: true},
			{Slug: "brownie-nuez", Name: "Brownie con nuez", Kind: "product", PriceCents: 450, Available: true},
		},
	}, 204)
	if items := load(ownerToken).Shops[0].Products; len(items) < 6 {
		t.Fatalf("expected imported items, got %d", len(items))
	}

	// 3. Team invitations and RBAC enforcement.
	postPanel(ownerToken, panelInput{Action: "invitar-miembro", ShopSlug: slug, MemberEmail: editor, MemberRole: "editor"}, 204)
	postPanel(ownerToken, panelInput{Action: "invitar-miembro", ShopSlug: slug, MemberEmail: staff, MemberRole: "staff"}, 204)
	// Cannot demote or remove the last owner.
	postPanel(ownerToken, panelInput{Action: "cambiar-rol-miembro", ShopSlug: slug, MemberEmail: owner, MemberRole: "editor"}, 400)
	postPanel(ownerToken, panelInput{Action: "eliminar-miembro", ShopSlug: slug, MemberEmail: owner}, 400)

	editorToken := login(editor)
	staffToken := login(staff)
	// Editor can create items but cannot edit shop profile.
	postPanel(editorToken, panelInput{Action: "crear-item", ShopSlug: slug, Item: product{Slug: "rol-canela", Name: "Rol de canela", Kind: "product", PriceCents: 350, Available: true}}, 204)
	postPanel(editorToken, panelInput{Action: "editar-tienda", ShopSlug: slug, Profile: shop{Name: "Hack", Theme: "arena"}}, 403)
	// Staff cannot create items.
	postPanel(staffToken, panelInput{Action: "crear-item", ShopSlug: slug, Item: product{Slug: "no-permitido", Name: "No", Kind: "product", PriceCents: 100, Available: true}}, 403)

	// 4. Pro gating on Free plan.
	postPanel(ownerToken, panelInput{Action: "editar-tienda", ShopSlug: slug, Profile: shop{Name: "Horno Demo", Theme: "arena", HideBranding: true}}, 400)
	postPanel(ownerToken, panelInput{Action: "editar-tienda", ShopSlug: slug, Profile: shop{
		Name: "Horno Demo", Theme: "arena",
		BookingConfig: bookingConfig{ReminderHoursBefore: 24},
	}}, 400)
	postPanel(ownerToken, panelInput{Action: "editar-tienda", ShopSlug: slug, Profile: shop{
		Name: "Horno Demo", Theme: "arena",
		Staff: []staffMember{{ID: "a", Name: "Ana", Active: true}, {ID: "b", Name: "Luis", Active: true}},
	}}, 400)

	// Record events with sources & create an old order (>30 days ago) to test Free vs Pro analytics & order history.
	evReq := httptest.NewRequest(http.MethodPost, "/api/shops/"+slug+"/events", strings.NewReader(`{"type":"shop_view","source":"instagram"}`))
	evReq.Header.Set("Content-Type", "application/json")
	evW := httptest.NewRecorder()
	mux.ServeHTTP(evW, evReq)
	if evW.Code != 204 {
		t.Fatalf("event post failed: %d", evW.Code)
	}
	if err := db.Create(&shopOrder{
		ShopSlug: slug, Code: "#OLD1", Status: "delivered", TotalCents: 1000,
		CreatedAt: time.Now().AddDate(0, 0, -45),
	}).Error; err != nil {
		t.Fatal(err)
	}
	freeShop := load(ownerToken).Shops[0]
	if !freeShop.Analytics.AdvancedLocked || len(freeShop.Analytics.Sources) != 0 || !freeShop.OrdersLimited || len(freeShop.Orders) != 0 {
		t.Fatalf("expected free plan gating on analytics and old orders: analytics=%+v orders=%d limited=%v", freeShop.Analytics, len(freeShop.Orders), freeShop.OrdersLimited)
	}

	// 5. Upgrade to Pro and verify unlocked features.
	postPanel(ownerToken, panelInput{Action: "cambiar-plan", ShopSlug: slug, Plan: "pro"}, 204)
	postPanel(ownerToken, panelInput{Action: "editar-tienda", ShopSlug: slug, Profile: shop{
		Name: "Horno Demo", Theme: "arena", HideBranding: true,
		BookingConfig: bookingConfig{ReminderHoursBefore: 24},
		Staff:         []staffMember{{ID: "a", Name: "Ana", Active: true}, {ID: "b", Name: "Luis", Active: true}},
	}}, 204)
	proShop := load(ownerToken).Shops[0]
	if proShop.Plan != "pro" || !proShop.HideBranding || proShop.Analytics.AdvancedLocked || len(proShop.Analytics.Sources) != 1 || proShop.Analytics.Sources[0].Source != "instagram" || proShop.OrdersLimited || len(proShop.Orders) != 1 {
		t.Fatalf("expected pro features unlocked: plan=%q hide=%v analytics=%+v orders=%d limited=%v", proShop.Plan, proShop.HideBranding, proShop.Analytics, len(proShop.Orders), proShop.OrdersLimited)
	}
}
