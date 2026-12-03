package main

import (
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const e2eShop = "prueba-e2e"

func prepareE2E(db *gorm.DB) error {
	open := dayHours{Open: "07:00", Close: "21:00"}
	zero := 0
	s := shop{
		Slug: e2eShop, Name: "Prueba E2E", Description: "Tienda para pruebas automáticas.", Theme: "costa",
		Locale: "es", Timezone: "America/El_Salvador", Currency: "USD",
		Hours:    []dayHours{open, open, open, open, open, open, open},
		Delivery: deliveryConfig{PickupEnabled: true},
	}
	items := []product{
		{ShopSlug: e2eShop, Slug: "corte", Name: "Corte de prueba", Kind: "service", DurationMinutes: 30, PriceCents: 1500, Available: true, Options: []option{}, Position: 1},
		{ShopSlug: e2eShop, Slug: "taza", Name: "Taza de prueba", Kind: "product", PriceCents: 1200, Available: true, Options: []option{}, Position: 2},
		{ShopSlug: e2eShop, Slug: "agotado", Name: "Producto agotado", Kind: "product", PriceCents: 900, Available: true, Stock: &zero, Options: []option{}, Position: 3},
	}
	return db.Transaction(func(tx *gorm.DB) error {
		for _, model := range []any{&reservation{}, &shopOrder{}, &shopReview{}, &waitlistEntry{}, &shopEvent{}, &product{}} {
			if err := tx.Where("shop_slug = ?", e2eShop).Delete(model).Error; err != nil {
				return err
			}
		}
		if err := tx.Clauses(clause.OnConflict{UpdateAll: true}).Create(&s).Error; err != nil {
			return err
		}
		return tx.Create(&items).Error
	})
}
