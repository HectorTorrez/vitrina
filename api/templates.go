package main

type shopTemplateDef struct {
	Key            string
	Theme          string
	Description    string
	Hours          []dayHours
	Delivery       deliveryConfig
	PaymentMethods []string
	Items          []product
}

var shopTemplates = map[string]shopTemplateDef{
	"nails": {
		Key:         "nails",
		Theme:       "rosa",
		Description: "Estudio de uñas y cuidado personal con reserva en línea.",
		Hours: []dayHours{
			{},
			{Open: "09:00", Close: "18:00"},
			{Open: "09:00", Close: "18:00"},
			{Open: "09:00", Close: "18:00"},
			{Open: "09:00", Close: "18:00"},
			{Open: "09:00", Close: "18:00"},
			{Open: "09:00", Close: "15:00"},
		},
		PaymentMethods: []string{"cash", "transfer", "card"},
		Items: []product{
			{
				Slug: "manicura-gel", Name: "Manicura en gel", Category: "Manicura", Badge: "popular",
				Description: "Limado, limpieza de cutícula y esmaltado semipermanente en gel.",
				Kind: "service", DurationMinutes: 45, PriceCents: 2000, Available: true, Position: 10,
				Options: []option{{Name: "Acabado", Values: []string{"Brillante", "Mate", "Diseño sencillo"}, Prices: []int{0, 0, 500}}},
			},
			{
				Slug: "pedicura-spa", Name: "Pedicura spa", Category: "Pedicura",
				Description: "Exfoliación, hidratación profunda y esmaltado tradicional o gel.",
				Kind: "service", DurationMinutes: 60, PriceCents: 2800, Available: true, Position: 20,
				Options: []option{{Name: "Esmalte", Values: []string{"Tradicional", "Gel"}, Prices: []int{0, 600}}},
			},
			{
				Slug: "acrilico-escultural", Name: "Uñas acrílicas", Category: "Extensiones", Badge: "new",
				Description: "Set completo de acrílico escultural con largo a elección.",
				Kind: "service", DurationMinutes: 90, PriceCents: 3800, Available: true, Position: 30,
				Options: []option{{Name: "Largo", Values: []string{"Corto", "Mediano", "Largo"}, Prices: []int{0, 500, 1000}}},
			},
			{
				Slug: "retiro-gel", Name: "Retiro de gel o acrílico", Category: "Mantenimiento",
				Description: "Retiro cuidadoso con hidratación de uñas y cutícula.",
				Kind: "service", DurationMinutes: 30, PriceCents: 1000, Available: true, Position: 40,
			},
		},
	},
	"bakery": {
		Key:         "bakery",
		Theme:       "arena",
		Description: "Repostería artesanal horneada todos los días bajo pedido.",
		Delivery: deliveryConfig{
			PickupEnabled:   true,
			DeliveryEnabled: true,
			DeliveryFeeMode: "coordinate",
		},
		PaymentMethods: []string{"cash", "transfer", "payment_link"},
		Items: []product{
			{
				Slug: "pastel-zanahoria", Name: "Pastel de zanahoria", Category: "Pasteles", Badge: "popular",
				Description: "Bizcocho húmedo con nueces y cobertura cremosa de queso.",
				Kind: "product", PriceCents: 2800, Available: true, Position: 10,
				Options: []option{{Name: "Porciones", Values: []string{"8 porciones", "12 porciones", "20 porciones"}, Prices: []int{0, 800, 1600}}},
			},
			{
				Slug: "caja-cupcakes-6", Name: "Caja de 6 cupcakes", Category: "Cupcakes",
				Description: "Surtido de vainilla, chocolate y red velvet con buttercream.",
				Kind: "product", PriceCents: 1500, Available: true, Position: 20,
				Options: []option{{Name: "Sabor", Values: []string{"Surtidos", "Chocolate", "Vainilla"}}},
			},
			{
				Slug: "galletas-chispas", Name: "Galletas con chispas de chocolate (6 u.)", Category: "Galletas", Badge: "new",
				Description: "Horneadas al momento, crujientes por fuera y suaves por dentro.",
				Kind: "product", PriceCents: 950, Available: true, Position: 30,
			},
			{
				Slug: "cheesecake-frutos-rojos", Name: "Cheesecake de frutos rojos", Category: "Postres fríos",
				Description: "Base de galleta artesanal con salsa casera de frutos rojos.",
				Kind: "product", PriceCents: 3200, Available: true, Position: 40,
			},
		},
	},
	"clothing": {
		Key:         "clothing",
		Theme:       "lienzo",
		Description: "Prendas esenciales y ediciones limitadas con envío a todo el país.",
		Delivery: deliveryConfig{
			PickupEnabled:   true,
			DeliveryEnabled: true,
			DeliveryFeeMode: "fixed",
			DeliveryFeeCents: 350,
		},
		PaymentMethods: []string{"cash", "transfer", "card", "payment_link"},
		Items: []product{
			{
				Slug: "camiseta-algodon", Name: "Camiseta básica de algodón", Category: "Básicos", Badge: "popular",
				Description: "Algodón 100% peinado de corte relajado para uso diario.",
				Kind: "product", PriceCents: 1800, Available: true, Position: 10,
				Options: []option{
					{Name: "Talla", Values: []string{"S", "M", "L", "XL"}},
					{Name: "Color", Values: []string{"Blanco", "Negro", "Arena"}},
				},
			},
			{
				Slug: "vestido-lino", Name: "Vestido midi de lino", Category: "Vestidos", Badge: "new",
				Description: "Tejido fresco de lino natural con caída ligera.",
				Kind: "product", PriceCents: 4200, CompareAtCents: 4900, Available: true, Position: 20,
				Options: []option{{Name: "Talla", Values: []string{"XS", "S", "M", "L"}}},
			},
			{
				Slug: "chaqueta-denim", Name: "Chaqueta denim clásica", Category: "Abrigos",
				Description: "Denim de gramaje medio con botones metálicos.",
				Kind: "product", PriceCents: 5500, Available: true, Position: 30,
				Options: []option{{Name: "Talla", Values: []string{"S", "M", "L"}}},
			},
			{
				Slug: "bolso-tote", Name: "Tote bag de lona", Category: "Accesorios",
				Description: "Lona resistente con bolsillo interior.",
				Kind: "product", PriceCents: 2200, Available: true, Position: 40,
			},
		},
	},
	"cafe": {
		Key:         "cafe",
		Theme:       "bosque",
		Description: "Café de especialidad, bebidas de temporada y panadería recién horneada.",
		Delivery: deliveryConfig{
			PickupEnabled:   true,
			DeliveryEnabled: true,
			DeliveryFeeMode: "coordinate",
		},
		PaymentMethods: []string{"cash", "card", "transfer"},
		Items: []product{
			{
				Slug: "latte-artesanal", Name: "Latte artesanal", Category: "Café caliente", Badge: "popular",
				Description: "Doble espresso de origen local con leche vaporizada.",
				Kind: "product", PriceCents: 425, Available: true, Position: 10,
				Options: []option{{Name: "Leche", Values: []string{"Entera", "Deslactosada", "Avena", "Almendra"}, Prices: []int{0, 0, 75, 75}}},
			},
			{
				Slug: "cold-brew", Name: "Cold brew 16 oz", Category: "Bebidas frías", Badge: "new",
				Description: "Extracción en frío de 18 horas con notas a cacao.",
				Kind: "product", PriceCents: 450, Available: true, Position: 20,
			},
			{
				Slug: "croissant-almendra", Name: "Croissant de almendra", Category: "Panadería",
				Description: "Hojaldre de mantequilla relleno de crema de almendra.",
				Kind: "product", PriceCents: 375, Available: true, Position: 30,
			},
			{
				Slug: "cafe-grano-250g", Name: "Café en grano de especialidad (250 g)", Category: "En grano",
				Description: "Tueste medio, notas a caramelo y cítricos.",
				Kind: "product", PriceCents: 1200, Available: true, Position: 40,
				Options: []option{{Name: "Molienda", Values: []string{"En grano", "Espresso", "Filtro / V60", "Prensa francesa"}}},
			},
		},
	},
}

func validTemplate(key string) bool {
	if key == "" {
		return true
	}
	_, ok := shopTemplates[key]
	return ok
}

// applyShopTemplate enriches a newly created shop with template defaults (preserving explicit user values)
// and returns starter catalog items ready to insert.
func applyShopTemplate(s *shop, key string) []product {
	tpl, ok := shopTemplates[key]
	if !ok {
		return nil
	}
	if s.Theme == "" || s.Theme == "costa" {
		s.Theme = tpl.Theme
	}
	if s.Description == "" {
		s.Description = tpl.Description
	}
	if len(s.Hours) == 0 && len(tpl.Hours) > 0 {
		s.Hours = append([]dayHours(nil), tpl.Hours...)
	}
	if !s.Delivery.PickupEnabled && !s.Delivery.DeliveryEnabled && (tpl.Delivery.PickupEnabled || tpl.Delivery.DeliveryEnabled) {
		s.Delivery = tpl.Delivery
	}
	if len(s.PaymentMethods) == 0 && len(tpl.PaymentMethods) > 0 {
		s.PaymentMethods = append([]string(nil), tpl.PaymentMethods...)
	}
	items := make([]product, 0, len(tpl.Items))
	for _, item := range tpl.Items {
		copyItem := item
		copyItem.ShopSlug = s.Slug
		if copyItem.Options == nil {
			copyItem.Options = []option{}
		}
		if copyItem.Gallery == nil {
			copyItem.Gallery = []string{}
		}
		items = append(items, copyItem)
	}
	return items
}
