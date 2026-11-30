package main

import (
	"fmt"
	"net/url"
	"strings"
	"unicode/utf8"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

func savePanelItem(db *gorm.DB, shopSlug string, item product, create bool) error {
	item.ShopSlug = shopSlug
	item.Artwork = ""
	if err := validatePanelItem(&item); err != nil {
		return err
	}
	if create {
		result := db.Clauses(clause.OnConflict{DoNothing: true}).Create(&item)
		if result.Error == nil && result.RowsAffected == 0 {
			return errConflict
		}
		return result.Error
	}
	result := db.Model(&product{}).Where("shop_slug = ? AND slug = ? AND kind = ?", shopSlug, item.Slug, item.Kind).
		Select("name", "description", "category", "badge", "price_cents", "compare_at_cents", "available", "stock", "image_url", "gallery", "options", "position", "hidden", "duration_minutes").Updates(&item)
	if result.Error == nil && result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return result.Error
}

const (
	maxItemDescription = 2000
	maxGalleryPhotos   = 8
)

// validImageURL accepts an uploaded photo or a public HTTPS image.
func validImageURL(raw string) bool {
	if validMediaPath(raw) {
		return true
	}
	parsed, err := url.Parse(raw)
	return err == nil && len(raw) <= 2048 && parsed.Scheme == "https" && parsed.Hostname() != "" && parsed.User == nil
}

func validatePanelItem(item *product) error {
	item.Name = strings.TrimSpace(item.Name)
	item.ImageURL = strings.TrimSpace(item.ImageURL)
	item.Description = strings.TrimSpace(item.Description)
	item.Category = strings.TrimSpace(item.Category)
	item.Badge = strings.ToLower(strings.TrimSpace(item.Badge))
	if !validSlug(item.Slug) || item.Name == "" || utf8.RuneCountInString(item.Name) > 120 {
		return validationError("Indicá un nombre y un enlace válido para la ficha")
	}
	if utf8.RuneCountInString(item.Category) > 40 {
		return validationError("La categoría puede tener hasta 40 caracteres")
	}
	if item.Badge != "" && item.Badge != "new" && item.Badge != "popular" && item.Badge != "sale" {
		return validationError("Elegí una etiqueta válida")
	}
	if item.PriceCents < 0 || item.PriceCents > 99999999 || item.CompareAtCents < 0 || item.CompareAtCents > 99999999 || item.Position < 0 || item.Position > 999999 {
		return validationError("Revisá el precio y la posición")
	}
	switch item.Kind {
	case "product":
		item.DurationMinutes = 0
		if item.Stock != nil && (*item.Stock < 0 || *item.Stock > 999999) {
			return validationError("El stock debe ser entre 0 y 999999 unidades")
		}
	case "service":
		item.Stock = nil
		if item.DurationMinutes < 1 || item.DurationMinutes > 1440 {
			return validationError("La duración del servicio debe estar entre 1 y 1440 minutos")
		}
	default:
		return validationError("Elegí producto o servicio")
	}
	if utf8.RuneCountInString(item.Description) > maxItemDescription {
		return validationError("La descripción puede tener hasta 2000 caracteres")
	}
	if item.ImageURL != "" && !validImageURL(item.ImageURL) {
		return validationError("Subí una foto o ingresá una URL HTTPS válida")
	}
	if len(item.Gallery) > maxGalleryPhotos {
		return validationError("Podés agregar hasta 8 fotos adicionales")
	}
	for i, photo := range item.Gallery {
		photo = strings.TrimSpace(photo)
		if !validImageURL(photo) {
			return validationError("Revisá las fotos adicionales: subilas de nuevo o usá URLs HTTPS válidas")
		}
		item.Gallery[i] = photo
	}
	if item.Gallery == nil {
		item.Gallery = []string{}
	}
	if len(item.Options) > 8 {
		return validationError("Podés agregar hasta 8 grupos de variantes")
	}
	names := make(map[string]bool)
	for index := range item.Options {
		group := &item.Options[index]
		group.Name = strings.TrimSpace(group.Name)
		if group.Name == "" || utf8.RuneCountInString(group.Name) > 60 || names[group.Name] || len(group.Values) == 0 || len(group.Values) > 12 {
			return validationError("Cada grupo necesita un nombre único y de 1 a 12 opciones")
		}
		names[group.Name] = true
		values := make(map[string]bool)
		for i, value := range group.Values {
			value = strings.TrimSpace(value)
			if value == "" || utf8.RuneCountInString(value) > 60 || values[value] {
				return validationError("Usá opciones únicas de hasta 60 caracteres")
			}
			group.Values[i] = value
			values[value] = true
		}
		if len(group.Prices) != 0 && len(group.Prices) != len(group.Values) {
			return validationError("Indicá un recargo por cada opción")
		}
		surcharge := false
		for _, cents := range group.Prices {
			if cents < 0 || cents > 99999999 {
				return validationError("Los recargos deben ser de 0 a 999999.99")
			}
			surcharge = surcharge || cents > 0
		}
		if !surcharge {
			group.Prices = nil
		}
	}
	if item.Options == nil {
		item.Options = []option{}
	}
	return nil
}

// Booked services keep their history, so they can only be hidden.
func deletePanelItem(db *gorm.DB, shopSlug, slug string) error {
	if !validSlug(slug) {
		return validationError("Indicá una ficha válida")
	}
	return withShopAgenda(db, shopSlug, func(tx *gorm.DB) error {
		var count int64
		if err := tx.Model(&reservation{}).Where("shop_slug = ? AND service_slug = ?", shopSlug, slug).Count(&count).Error; err != nil {
			return err
		}
		if count > 0 {
			return validationError("Este servicio tiene citas registradas. Ocultalo del catálogo en lugar de eliminarlo.")
		}
		result := tx.Where("shop_slug = ? AND slug = ?", shopSlug, slug).Delete(&product{})
		if result.Error == nil && result.RowsAffected == 0 {
			return gorm.ErrRecordNotFound
		}
		return result.Error
	})
}

func reorderPanelItems(db *gorm.DB, shopSlug string, slugs []string) error {
	if len(slugs) == 0 || len(slugs) > 500 {
		return validationError("Indicá un orden válido")
	}
	seen := make(map[string]bool, len(slugs))
	for _, slug := range slugs {
		if !validSlug(slug) || seen[slug] {
			return validationError("Indicá fichas válidas para ordenar")
		}
		seen[slug] = true
	}
	return db.Transaction(func(tx *gorm.DB) error {
		for index, slug := range slugs {
			if err := tx.Model(&product{}).Where("shop_slug = ? AND slug = ?", shopSlug, slug).
				Update("position", index*10).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

const maxBulkImportItems = 200

func importPanelItems(db *gorm.DB, shopSlug string, items []product) error {
	if len(items) == 0 {
		return validationError("Agregá al menos una ficha para importar")
	}
	if len(items) > maxBulkImportItems {
		return validationError("Podés importar hasta 200 fichas a la vez")
	}
	return db.Transaction(func(tx *gorm.DB) error {
		var existing []struct {
			Slug     string
			Position int
		}
		if err := tx.Model(&product{}).Select("slug, position").Where("shop_slug = ?", shopSlug).Find(&existing).Error; err != nil {
			return err
		}
		usedSlugs := make(map[string]bool, len(existing)+len(items))
		maxPos := 0
		for _, row := range existing {
			usedSlugs[row.Slug] = true
			if row.Position > maxPos {
				maxPos = row.Position
			}
		}
		nextPos := ((maxPos / 10) + 1) * 10
		prepared := make([]product, 0, len(items))
		for i, raw := range items {
			item := raw
			item.ShopSlug = shopSlug
			item.Artwork = ""
			if item.Kind == "" {
				item.Kind = "product"
			}
			if item.Kind == "service" && item.DurationMinutes == 0 {
				item.DurationMinutes = 30
			}
			baseSlug := strings.ToLower(strings.TrimSpace(item.Slug))
			if !validSlug(baseSlug) {
				return validationError(fmt.Sprintf("Fila %d: indicá un enlace válido", i+1))
			}
			slug := baseSlug
			for n := 2; usedSlugs[slug]; n++ {
				suffix := fmt.Sprintf("-%d", n)
				prefix := baseSlug
				if len(prefix)+len(suffix) > 64 {
					prefix = strings.TrimRight(prefix[:64-len(suffix)], "-")
				}
				slug = prefix + suffix
			}
			item.Slug = slug
			usedSlugs[slug] = true
			if item.Position == 0 {
				item.Position = nextPos
				nextPos += 10
			}
			if err := validatePanelItem(&item); err != nil {
				return validationError(fmt.Sprintf("Fila %d (%s): %s", i+1, item.Name, err.Error()))
			}
			prepared = append(prepared, item)
		}
		return tx.Create(&prepared).Error
	})
}
