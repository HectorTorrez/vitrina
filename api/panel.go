package main

import (
	"errors"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type shopMembership struct {
	SellerEmail string `gorm:"primaryKey"`
	ShopSlug    string `gorm:"primaryKey;index"`
	Role        string `gorm:"not null;default:'owner'"`
	Seller      seller `gorm:"foreignKey:SellerEmail;references:Email;constraint:OnDelete:CASCADE"`
	Shop        shop   `gorm:"foreignKey:ShopSlug;references:Slug;constraint:OnDelete:CASCADE"`
}

type shopMemberInfo struct {
	Email string `json:"email"`
	Role  string `json:"role"`
}

var validMemberRoles = []string{"owner", "editor", "staff"}

func normalizeMemberRole(role string) string {
	r := strings.ToLower(strings.TrimSpace(role))
	if slices.Contains(validMemberRoles, r) {
		return r
	}
	return "owner"
}

func canPerformPanelAction(role, action string) bool {
	switch normalizeMemberRole(role) {
	case "owner":
		return true
	case "editor":
		switch action {
		case "crear-item", "editar-item", "eliminar-item", "reordenar-items", "importar-items",
			"agendar", "reprogramar", "cancelar",
			"estado-pedido", "crear-cupon", "editar-cupon", "eliminar-cupon":
			return true
		}
		return false
	case "staff":
		switch action {
		case "agendar", "reprogramar", "cancelar", "estado-pedido":
			return true
		}
		return false
	default:
		return false
	}
}

type panelShop struct {
	shop
	Role             string           `json:"role"`
	Members          []shopMemberInfo `json:"members"`
	Bookings         []panelBooking   `json:"bookings"`
	Orders           []panelOrder     `json:"orders"`
	OrdersTotalCount int64            `json:"ordersTotalCount"`
	OrdersLimited    bool             `json:"ordersLimited,omitempty"`
	Coupons          []shopCoupon     `json:"coupons"`
	Analytics        shopAnalytics    `json:"analytics"`
}

type panelAccess struct {
	Email    string      `json:"email"`
	Operator bool        `json:"operator"`
	Shops    []panelShop `json:"shops"`
}

type panelInput struct {
	Booking     panelBooking
	Item        product
	Items       []product
	Order       []string
	OrderID     uint
	OrderStatus string
	Coupon      shopCoupon
	Action      string
	ShopSlug    string
	Email       string
	Template    string
	MemberEmail string
	MemberRole  string
	Plan        string
	Profile     shop
}

var (
	slugPattern     = regexp.MustCompile(`^[a-z0-9]+(-[a-z0-9]+)*$`)
	whatsappPattern = regexp.MustCompile(`^[1-9][0-9]{6,14}$`)
	handlePattern   = regexp.MustCompile(`^[A-Za-z0-9_.]{1,32}$`)
)

func validSlug(slug string) bool {
	return len(slug) <= 64 && slugPattern.MatchString(slug)
}

func panelRoutes(mux *http.ServeMux, db *gorm.DB) {
	mux.HandleFunc("GET /api/panel", authenticated(db, func(w http.ResponseWriter, r *http.Request, q *gorm.DB, account seller) {
		result, err := loadPanel(q, account)
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, result)
	}))
	mux.HandleFunc("POST /api/panel", authenticated(db, func(w http.ResponseWriter, r *http.Request, q *gorm.DB, account seller) {
		var input panelInput
		if !readJSON(w, r, &input, 512*1024) {
			return
		}
		if err := changePanel(q, account, input); err != nil {
			writeError(w, err)
			return
		}
		publishPanelChange(input)
		w.WriteHeader(http.StatusNoContent)
	}))
}

func publishPanelChange(input panelInput) {
	switch input.Action {
	case "editar-tienda", "crear-item", "editar-item", "eliminar-item", "reordenar-items", "importar-items", "cambiar-plan":
		liveHub.publish(input.ShopSlug, "shop", "bookings")
	case "agendar", "reprogramar", "cancelar":
		liveHub.publish(input.ShopSlug, "bookings")
	case "estado-pedido", "crear-cupon", "editar-cupon", "eliminar-cupon":
		liveHub.publish(input.ShopSlug, "orders")
	case "crear-tienda", "invitar-miembro", "cambiar-rol-miembro", "eliminar-miembro":
		liveHub.publish(input.ShopSlug, "shop")
	}
}

func loadPanel(db *gorm.DB, account seller) (panelAccess, error) {
	result := panelAccess{Email: account.Email, Operator: account.Operator, Shops: []panelShop{}}
	var myMemberships []shopMembership
	if err := db.Where("seller_email = ?", account.Email).Find(&myMemberships).Error; err != nil {
		return result, err
	}
	if len(myMemberships) == 0 {
		return result, nil
	}
	roleByShop := make(map[string]string, len(myMemberships))
	slugs := make([]string, 0, len(myMemberships))
	for _, m := range myMemberships {
		roleByShop[m.ShopSlug] = normalizeMemberRole(m.Role)
		slugs = append(slugs, m.ShopSlug)
	}
	var shops []shop
	err := db.Preload("Products", catalogOrder).
		Where("slug IN ?", slugs).
		Order("name, slug").Find(&shops).Error
	if err != nil {
		return result, err
	}
	zones := make(map[string]*time.Location, len(shops))
	shopsBySlug := make(map[string]shop, len(shops))
	for _, s := range shops {
		zones[s.Slug] = s.location()
		shopsBySlug[s.Slug] = s
	}
	var allMemberships []shopMembership
	if err := db.Where("shop_slug IN ?", slugs).Order("seller_email").Find(&allMemberships).Error; err != nil {
		return result, err
	}
	membersByShop := make(map[string][]shopMemberInfo, len(shops))
	for _, m := range allMemberships {
		membersByShop[m.ShopSlug] = append(membersByShop[m.ShopSlug], shopMemberInfo{
			Email: m.SellerEmail,
			Role:  normalizeMemberRole(m.Role),
		})
	}
	bookings, err := loadPanelBookings(db, account.Email, zones, shopsBySlug)
	if err != nil {
		return result, err
	}
	orders, orderTotals, ordersLimited, err := loadPanelOrders(db, account.Email, zones, shopsBySlug)
	if err != nil {
		return result, err
	}
	coupons, err := loadPanelCoupons(db, account.Email)
	if err != nil {
		return result, err
	}
	analytics := loadPanelAnalytics(db, account.Email, shopsBySlug)
	for _, s := range shops {
		shopBookings := bookings[s.Slug]
		if shopBookings == nil {
			shopBookings = []panelBooking{}
		}
		shopOrders := orders[s.Slug]
		if shopOrders == nil {
			shopOrders = []panelOrder{}
		}
		shopCoupons := coupons[s.Slug]
		if shopCoupons == nil {
			shopCoupons = []shopCoupon{}
		}
		shopMembers := membersByShop[s.Slug]
		if shopMembers == nil {
			shopMembers = []shopMemberInfo{}
		}
		stat := analytics[s.Slug]
		if stat.TopItems == nil {
			stat.TopItems = []topItemStat{}
		}
		result.Shops = append(result.Shops, panelShop{
			shop:             s,
			Role:             roleByShop[s.Slug],
			Members:          shopMembers,
			Bookings:         shopBookings,
			Orders:           shopOrders,
			OrdersTotalCount: orderTotals[s.Slug],
			OrdersLimited:    ordersLimited[s.Slug],
			Coupons:          shopCoupons,
			Analytics:        stat,
		})
	}
	return result, nil
}

func changePanel(db *gorm.DB, account seller, input panelInput) error {
	if !validSlug(input.ShopSlug) {
		return validationError("Indicá un enlace válido para la tienda")
	}
	if input.Action == "crear-tienda" {
		if !account.Operator {
			// Sellers without a shop (for example when their link was taken) can open their own.
			var owned int64
			if err := db.Model(&shopMembership{}).Where("seller_email = ?", account.Email).Count(&owned).Error; err != nil {
				return err
			}
			if owned > 0 {
				return errForbidden
			}
			input.Email = account.Email
		}
		return createPanelShop(db, input)
	}
	var membership shopMembership
	err := db.Take(&membership, "seller_email = ? AND shop_slug = ?", account.Email, input.ShopSlug).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return errForbidden
	}
	if err != nil {
		return err
	}
	memberRole := normalizeMemberRole(membership.Role)
	if !account.Operator && !canPerformPanelAction(memberRole, input.Action) {
		return errForbidden
	}
	switch input.Action {
	case "editar-tienda":
		var existing shop
		if err := db.Take(&existing, "slug = ?", input.ShopSlug).Error; err != nil {
			return err
		}
		profile, err := validatedProfile(input.Profile)
		if err != nil {
			return err
		}
		if !existing.isPro() {
			if profile.HideBranding {
				return validationError("Quitar la marca de Vitrina requiere el plan Pro")
			}
			if len(profile.Staff) > 1 {
				return validationError("Configurar múltiples especialistas requiere el plan Pro")
			}
			if profile.BookingConfig.ReminderHoursBefore > 0 || profile.BookingConfig.Reminder2HoursBefore > 0 {
				return validationError("Los recordatorios automáticos por correo requieren el plan Pro")
			}
		}
		return db.Model(&shop{}).Where("slug = ?", input.ShopSlug).
			Select("name", "description", "theme", "accent_color", "locale", "timezone", "currency", "hide_branding", "blocked_dates", "booking_config", "staff", "style", "delivery", "payment_methods", "policies", "faqs", "logo_url", "background_url", "instagram", "tiktok", "facebook", "website", "address", "map_url", "whatsapp", "hours").Updates(&profile).Error
	case "crear-item", "editar-item":
		return savePanelItem(db, input.ShopSlug, input.Item, input.Action == "crear-item")
	case "eliminar-item":
		return deletePanelItem(db, input.ShopSlug, input.Item.Slug)
	case "reordenar-items":
		return reorderPanelItems(db, input.ShopSlug, input.Order)
	case "importar-items":
		return importPanelItems(db, input.ShopSlug, input.Items)
	case "agendar", "reprogramar", "cancelar":
		return changePanelBooking(db, input)
	case "estado-pedido":
		return updateOrderStatus(db, input.ShopSlug, input.OrderID, input.OrderStatus)
	case "crear-cupon", "editar-cupon":
		return savePanelCoupon(db, input.ShopSlug, input.Coupon, input.Action == "crear-cupon")
	case "eliminar-cupon":
		return deletePanelCoupon(db, input.ShopSlug, input.Coupon.ID)
	case "invitar-miembro":
		return inviteShopMember(db, input.ShopSlug, input.MemberEmail, input.MemberRole)
	case "cambiar-rol-miembro":
		return updateShopMemberRole(db, input.ShopSlug, input.MemberEmail, input.MemberRole)
	case "eliminar-miembro":
		return removeShopMember(db, input.ShopSlug, input.MemberEmail)
	case "cambiar-plan":
		return updateShopPlan(db, input.ShopSlug, input.Plan)
	default:
		return validationError("Acción inválida")
	}
}

func inviteShopMember(db *gorm.DB, shopSlug, rawEmail, rawRole string) error {
	email, valid := sellerEmail(rawEmail)
	if !valid {
		return validationError("Indicá un correo electrónico válido")
	}
	role := strings.ToLower(strings.TrimSpace(rawRole))
	if !slices.Contains(validMemberRoles, role) {
		return validationError("Elegí un rol válido (owner, editor o staff)")
	}
	return db.Transaction(func(tx *gorm.DB) error {
		var count int64
		if err := tx.Model(&shopMembership{}).Where("shop_slug = ?", shopSlug).Count(&count).Error; err != nil {
			return err
		}
		if count >= 25 {
			return validationError("Podés tener hasta 25 miembros por tienda")
		}
		if err := ensureSeller(tx, email); err != nil {
			return err
		}
		res := tx.Clauses(clause.OnConflict{DoNothing: true}).Create(&shopMembership{
			SellerEmail: email,
			ShopSlug:    shopSlug,
			Role:        role,
		})
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return errConflict
		}
		return nil
	})
}

func updateShopMemberRole(db *gorm.DB, shopSlug, rawEmail, rawRole string) error {
	email, valid := sellerEmail(rawEmail)
	if !valid {
		return validationError("Indicá un correo electrónico válido")
	}
	role := strings.ToLower(strings.TrimSpace(rawRole))
	if !slices.Contains(validMemberRoles, role) {
		return validationError("Elegí un rol válido (owner, editor o staff)")
	}
	return db.Transaction(func(tx *gorm.DB) error {
		var target shopMembership
		if err := tx.Take(&target, "shop_slug = ? AND seller_email = ?", shopSlug, email).Error; err != nil {
			return err
		}
		if normalizeMemberRole(target.Role) == "owner" && role != "owner" {
			var owners int64
			if err := tx.Model(&shopMembership{}).Where("shop_slug = ? AND (role = 'owner' OR role = '')", shopSlug).Count(&owners).Error; err != nil {
				return err
			}
			if owners <= 1 {
				return validationError("La tienda debe tener al menos un propietario")
			}
		}
		return tx.Model(&shopMembership{}).Where("shop_slug = ? AND seller_email = ?", shopSlug, email).Update("role", role).Error
	})
}

func removeShopMember(db *gorm.DB, shopSlug, rawEmail string) error {
	email, valid := sellerEmail(rawEmail)
	if !valid {
		return validationError("Indicá un correo electrónico válido")
	}
	return db.Transaction(func(tx *gorm.DB) error {
		var target shopMembership
		if err := tx.Take(&target, "shop_slug = ? AND seller_email = ?", shopSlug, email).Error; err != nil {
			return err
		}
		if normalizeMemberRole(target.Role) == "owner" {
			var owners int64
			if err := tx.Model(&shopMembership{}).Where("shop_slug = ? AND (role = 'owner' OR role = '')", shopSlug).Count(&owners).Error; err != nil {
				return err
			}
			if owners <= 1 {
				return validationError("La tienda debe tener al menos un propietario")
			}
		}
		return tx.Where("shop_slug = ? AND seller_email = ?", shopSlug, email).Delete(&shopMembership{}).Error
	})
}

func updateShopPlan(db *gorm.DB, shopSlug, rawPlan string) error {
	plan := strings.ToLower(strings.TrimSpace(rawPlan))
	if plan != "free" && plan != "pro" {
		return validationError("Elegí un plan válido (free o pro)")
	}
	updates := map[string]any{"plan": plan}
	if plan == "free" {
		updates["hide_branding"] = false
	}
	return db.Model(&shop{}).Where("slug = ?", shopSlug).Updates(updates).Error
}

func createPanelShop(db *gorm.DB, input panelInput) error {
	email, valid := sellerEmail(input.Email)
	if !valid {
		return validationError("Indicá un correo válido para el vendedor")
	}
	tpl := strings.TrimSpace(input.Template)
	if !validTemplate(tpl) {
		return validationError("Elegí una plantilla válida")
	}
	profile, err := validatedProfile(input.Profile)
	if err != nil {
		return err
	}
	profile.Slug = input.ShopSlug
	profile.Plan = "free"
	profile.HideBranding = false
	starterItems := applyShopTemplate(&profile, tpl)
	return db.Transaction(func(tx *gorm.DB) error {
		result := tx.Clauses(clause.OnConflict{DoNothing: true}).Create(&profile)
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected == 0 {
			return errConflict
		}
		if len(starterItems) > 0 {
			if err := tx.Clauses(clause.OnConflict{DoNothing: true}).Create(&starterItems).Error; err != nil {
				return err
			}
		}
		if err := ensureSeller(tx, email); err != nil {
			return err
		}
		return tx.Create(&shopMembership{SellerEmail: email, ShopSlug: profile.Slug, Role: "owner"}).Error
	})
}

// Keep in sync with the themes in web/src/themes.ts.
var themes = []string{"costa", "arena", "noche", "lienzo", "rosa", "sol", "cielo", "lavanda", "bosque"}

var (
	accentPattern       = regexp.MustCompile(`^#[0-9a-f]{6}$`)
	validStyleFonts     = []string{"", "fraunces", "bricolage", "playfair", "dm-sans", "space-grotesk"}
	validStyleRadii     = []string{"", "sharp", "soft", "pill"}
	validStyleButtons   = []string{"", "solid", "outline", "soft"}
	validStyleHeroes    = []string{"", "left", "center", "compact"}
	validStyleCatalogs  = []string{"", "grid", "list"}
	validStyleAspects   = []string{"", "4/5", "1/1", "4/3"}
	validCurrencies     = []string{"USD", "EUR", "MXN", "GTQ", "HNL", "NIO", "CRC", "COP", "ARS", "PEN", "CLP", "GBP", "CAD"}
)

func validatedStyle(input shopStyle) (shopStyle, error) {
	style := shopStyle{
		Font:          strings.TrimSpace(input.Font),
		BgColor:       strings.ToLower(strings.TrimSpace(input.BgColor)),
		SurfaceColor:  strings.ToLower(strings.TrimSpace(input.SurfaceColor)),
		InkColor:      strings.ToLower(strings.TrimSpace(input.InkColor)),
		Radius:        strings.TrimSpace(input.Radius),
		ButtonStyle:   strings.TrimSpace(input.ButtonStyle),
		HeroLayout:    strings.TrimSpace(input.HeroLayout),
		CatalogLayout: strings.TrimSpace(input.CatalogLayout),
		CardAspect:    strings.TrimSpace(input.CardAspect),
		VeilOpacity:   input.VeilOpacity,
		Announcement:  strings.TrimSpace(input.Announcement),
	}
	if !slices.Contains(validStyleFonts, style.Font) {
		return shopStyle{}, validationError("Elegí una tipografía válida")
	}
	for _, color := range []string{style.BgColor, style.SurfaceColor, style.InkColor} {
		if color != "" && !accentPattern.MatchString(color) {
			return shopStyle{}, validationError("Elegí colores en formato hexadecimal válido")
		}
	}
	if !slices.Contains(validStyleRadii, style.Radius) {
		return shopStyle{}, validationError("Elegí un estilo de bordes válido")
	}
	if !slices.Contains(validStyleButtons, style.ButtonStyle) {
		return shopStyle{}, validationError("Elegí un estilo de botones válido")
	}
	if !slices.Contains(validStyleHeroes, style.HeroLayout) {
		return shopStyle{}, validationError("Elegí un diseño de portada válido")
	}
	if !slices.Contains(validStyleCatalogs, style.CatalogLayout) {
		return shopStyle{}, validationError("Elegí un diseño de catálogo válido")
	}
	if !slices.Contains(validStyleAspects, style.CardAspect) {
		return shopStyle{}, validationError("Elegí una proporción de imagen válida")
	}
	if style.VeilOpacity != 0 && (style.VeilOpacity < 40 || style.VeilOpacity > 95) {
		return shopStyle{}, validationError("La opacidad del fondo debe estar entre 40 y 95")
	}
	if utf8.RuneCountInString(style.Announcement) > 140 {
		return shopStyle{}, validationError("El anuncio puede tener hasta 140 caracteres")
	}
	return style, nil
}

func validatedProfile(input shop) (shop, error) {
	style, err := validatedStyle(input.Style)
	if err != nil {
		return shop{}, err
	}
	delivery, err := validatedDelivery(input.Delivery)
	if err != nil {
		return shop{}, err
	}
	paymentMethods, err := validatedPaymentMethods(input.PaymentMethods)
	if err != nil {
		return shop{}, err
	}
	policies, err := validatedPolicies(input.Policies)
	if err != nil {
		return shop{}, err
	}
	faqs, err := validatedFAQs(input.FAQs)
	if err != nil {
		return shop{}, err
	}
	profile := shop{
		Name:           strings.TrimSpace(input.Name),
		Description:    strings.TrimSpace(input.Description),
		Theme:          input.Theme,
		AccentColor:    strings.ToLower(input.AccentColor),
		Locale:         strings.ToLower(strings.TrimSpace(input.Locale)),
		Timezone:       strings.TrimSpace(input.Timezone),
		Currency:       strings.ToUpper(strings.TrimSpace(input.Currency)),
		HideBranding:   input.HideBranding,
		Style:          style,
		Delivery:       delivery,
		PaymentMethods: paymentMethods,
		Policies:       policies,
		FAQs:           faqs,
		LogoURL:        input.LogoURL,
		BackgroundURL:  input.BackgroundURL,
		Instagram:      strings.TrimPrefix(strings.TrimSpace(input.Instagram), "@"),
		TikTok:         strings.TrimPrefix(strings.TrimSpace(input.TikTok), "@"),
		Facebook:       strings.TrimPrefix(strings.TrimSpace(input.Facebook), "@"),
		Website:        strings.TrimSpace(input.Website),
		Address:        strings.TrimSpace(input.Address),
		MapURL:         strings.TrimSpace(input.MapURL),
	}
	if profile.Timezone == "" {
		profile.Timezone = "America/El_Salvador"
	}
	if _, err := time.LoadLocation(profile.Timezone); err != nil {
		return shop{}, validationError("Elegí una zona horaria válida")
	}
	if profile.Currency == "" {
		profile.Currency = "USD"
	}
	if !slices.Contains(validCurrencies, profile.Currency) {
		return shop{}, validationError("Elegí una moneda válida")
	}
	if len(input.BlockedDates) > 60 {
		return shop{}, validationError("Podés bloquear hasta 60 fechas")
	}
	seenDates := make(map[string]bool)
	blocked := make([]string, 0, len(input.BlockedDates))
	for _, raw := range input.BlockedDates {
		d := strings.TrimSpace(raw)
		if _, err := time.Parse(localDate, d); err != nil {
			return shop{}, validationError("Usá fechas bloqueadas con formato YYYY-MM-DD")
		}
		if !seenDates[d] {
			seenDates[d] = true
			blocked = append(blocked, d)
		}
	}
	slices.Sort(blocked)
	profile.BlockedDates = blocked
	hours, err := validatedHours(input.Hours)
	if err != nil {
		return shop{}, err
	}
	profile.Hours = hours
	cfg, err := validatedBookingConfig(input.BookingConfig)
	if err != nil {
		return shop{}, err
	}
	profile.BookingConfig = cfg
	staff, err := validatedStaff(input.Staff)
	if err != nil {
		return shop{}, err
	}
	profile.Staff = staff
	if profile.Name == "" || utf8.RuneCountInString(profile.Name) > 100 || utf8.RuneCountInString(profile.Description) > 500 {
		return shop{}, validationError("Indicá un nombre de hasta 100 caracteres y una descripción de hasta 500")
	}
	for _, path := range []string{profile.LogoURL, profile.BackgroundURL} {
		if path != "" && !validMediaPath(path) {
			return shop{}, validationError("Subí una imagen válida para tu tienda")
		}
	}
	if profile.AccentColor != "" && !accentPattern.MatchString(profile.AccentColor) {
		return shop{}, validationError("Elegí un color principal válido")
	}
	if !slices.Contains(themes, profile.Theme) {
		return shop{}, validationError("Elegí un tema válido")
	}
	if profile.Locale != "" && profile.Locale != "es" && profile.Locale != "en" {
		return shop{}, validationError("Elegí un idioma válido")
	}
	for _, handle := range []string{profile.Instagram, profile.TikTok} {
		if handle != "" && !handlePattern.MatchString(handle) {
			return shop{}, validationError("Ingresá los usuarios de Instagram y TikTok sin la dirección web")
		}
	}
	if profile.Facebook != "" && (utf8.RuneCountInString(profile.Facebook) > 64 || strings.ContainsAny(profile.Facebook, " \t\n/")) {
		return shop{}, validationError("Ingresá solo el nombre de usuario de Facebook")
	}
	if utf8.RuneCountInString(profile.Address) > 200 {
		return shop{}, validationError("La dirección puede tener hasta 200 caracteres")
	}
	for _, raw := range []string{profile.Website, profile.MapURL} {
		if raw == "" {
			continue
		}
		parsed, err := url.Parse(raw)
		if err != nil || len(raw) > 512 || (parsed.Scheme != "https" && parsed.Scheme != "http") || parsed.Hostname() == "" || parsed.User != nil {
			return shop{}, validationError("Ingresá enlaces válidos que empiecen con https://")
		}
	}
	if whatsapp := strings.TrimSpace(input.Whatsapp); whatsapp != "" {
		phone := strings.TrimPrefix(whatsapp, "+")
		if !whatsappPattern.MatchString(phone) {
			return shop{}, validationError("Ingresá el número de WhatsApp en formato internacional")
		}
		profile.Whatsapp = phone
	}
	return profile, nil
}

func validatedBookingConfig(input bookingConfig) (bookingConfig, error) {
	cfg := input
	if cfg.BufferMinutes < 0 || cfg.BufferMinutes > 120 {
		return bookingConfig{}, validationError("El tiempo de descanso entre citas debe estar entre 0 y 120 minutos")
	}
	if cfg.LeadTimeMinutes != 0 && (cfg.LeadTimeMinutes < 15 || cfg.LeadTimeMinutes > 10080) {
		return bookingConfig{}, validationError("La anticipación mínima debe estar entre 15 minutos y 7 días")
	}
	if cfg.HorizonDays != 0 && (cfg.HorizonDays < 1 || cfg.HorizonDays > 365) {
		return bookingConfig{}, validationError("El horizonte de reserva debe estar entre 1 y 365 días")
	}
	if cfg.CancelNoticeHours < 0 || cfg.CancelNoticeHours > 168 {
		return bookingConfig{}, validationError("El aviso de cancelación debe estar entre 0 y 168 horas")
	}
	if cfg.ReminderHoursBefore < 0 || cfg.ReminderHoursBefore > 72 {
		return bookingConfig{}, validationError("El primer recordatorio debe estar entre 0 y 72 horas antes")
	}
	if cfg.Reminder2HoursBefore < 0 || cfg.Reminder2HoursBefore > 72 {
		return bookingConfig{}, validationError("El segundo recordatorio debe estar entre 0 y 72 horas antes")
	}
	if cfg.Reminder2HoursBefore != 0 && cfg.Reminder2HoursBefore == cfg.ReminderHoursBefore {
		cfg.Reminder2HoursBefore = 0
	}
	return cfg, nil
}

func validatedStaff(input []staffMember) ([]staffMember, error) {
	if len(input) == 0 {
		return []staffMember{}, nil
	}
	if len(input) > 20 {
		return nil, validationError("Podés agregar hasta 20 especialistas o estaciones")
	}
	seen := make(map[string]bool, len(input))
	out := make([]staffMember, 0, len(input))
	for _, m := range input {
		id := strings.ToLower(strings.TrimSpace(m.ID))
		if !validSlug(id) {
			return nil, validationError("Cada especialista necesita un identificador válido")
		}
		if seen[id] {
			return nil, validationError("No puede haber dos especialistas con el mismo identificador")
		}
		seen[id] = true
		name := strings.TrimSpace(m.Name)
		if name == "" || utf8.RuneCountInString(name) > 80 {
			return nil, validationError("Indicá un nombre de hasta 80 caracteres para cada especialista")
		}
		role := strings.TrimSpace(m.Role)
		if utf8.RuneCountInString(role) > 60 {
			return nil, validationError("El rol del especialista puede tener hasta 60 caracteres")
		}
		var services []string
		seenSvc := make(map[string]bool)
		for _, raw := range m.ServiceSlugs {
			slug := strings.TrimSpace(raw)
			if slug == "" || seenSvc[slug] {
				continue
			}
			if !validSlug(slug) {
				return nil, validationError("Servicio asignado inválido en especialista")
			}
			seenSvc[slug] = true
			services = append(services, slug)
		}
		hours, err := validatedHours(m.Hours)
		if err != nil {
			return nil, err
		}
		out = append(out, staffMember{
			ID:           id,
			Name:         name,
			Role:         role,
			Active:       m.Active,
			ServiceSlugs: services,
			Hours:        hours,
		})
	}
	return out, nil
}

func validatedPolicies(input shopPolicies) (shopPolicies, error) {
	p := shopPolicies{
		Shipping:     strings.TrimSpace(input.Shipping),
		Returns:      strings.TrimSpace(input.Returns),
		Cancellation: strings.TrimSpace(input.Cancellation),
	}
	for _, text := range []string{p.Shipping, p.Returns, p.Cancellation} {
		if utf8.RuneCountInString(text) > 600 {
			return shopPolicies{}, validationError("Cada política puede tener hasta 600 caracteres")
		}
	}
	return p, nil
}

func validatedFAQs(input []shopFAQ) ([]shopFAQ, error) {
	if len(input) == 0 {
		return []shopFAQ{}, nil
	}
	out := make([]shopFAQ, 0, len(input))
	for _, item := range input {
		q := strings.TrimSpace(item.Question)
		a := strings.TrimSpace(item.Answer)
		if q == "" && a == "" {
			continue
		}
		if q == "" || a == "" {
			return nil, validationError("Cada pregunta frecuente necesita pregunta y respuesta")
		}
		if utf8.RuneCountInString(q) > 160 {
			return nil, validationError("Cada pregunta puede tener hasta 160 caracteres")
		}
		if utf8.RuneCountInString(a) > 600 {
			return nil, validationError("Cada respuesta puede tener hasta 600 caracteres")
		}
		out = append(out, shopFAQ{Question: q, Answer: a})
	}
	if len(out) > 15 {
		return nil, validationError("Podés agregar hasta 15 preguntas frecuentes")
	}
	return out, nil
}
