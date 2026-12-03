package main

import (
	"bytes"
	"image"
	"os"
	"testing"
)

func TestShareCardAndIcon(t *testing.T) {
	t.Setenv("VITRINA_UPLOAD_DIR", t.TempDir())
	s := shop{Slug: "luna-unas", Name: "Luna Uñas y un nombre muy largo que tiene que cortarse en dos renglones como máximo", Description: "Manicura y cuidado de uñas con cita previa.", Theme: "noche", AccentColor: "#ffd400"}
	card, err := shareCard(s)
	if err != nil {
		t.Fatal(err)
	}
	cfg, format, err := image.DecodeConfig(bytes.NewReader(card))
	if err != nil || format != "png" || cfg.Width != 1200 || cfg.Height != 630 {
		t.Fatalf("card: %v %s %dx%d", err, format, cfg.Width, cfg.Height)
	}
	icon, err := appIcon(s, 512)
	if err != nil {
		t.Fatal(err)
	}
	if cfg, _, _ := image.DecodeConfig(bytes.NewReader(icon)); cfg.Width != 512 || cfg.Height != 512 {
		t.Fatalf("icon: %dx%d", cfg.Width, cfg.Height)
	}
	if readableOn("#ffd400") != "#111111" || readableOn("#194e47") != "#ffffff" {
		t.Fatal("readableOn")
	}
	if th := themeFor(shop{Theme: "noche", Style: shopStyle{BgColor: "#ffffff"}}); contrast(th.ink, th.bg) < 4.5 || contrast(th.muted, th.bg) < 4.5 {
		t.Fatalf("unreadable card colors: %+v", th)
	}
	if initials("  luna  uñas ") != "LU" || initials("") != "V" {
		t.Fatal("initials")
	}
	if dir := os.Getenv("SHARE_PREVIEW_DIR"); dir != "" {
		os.WriteFile(dir+"/card.png", card, 0o644)
		os.WriteFile(dir+"/icon.png", icon, 0o644)
	}
}
