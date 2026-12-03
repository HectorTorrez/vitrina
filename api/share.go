package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/png"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"unicode"

	xdraw "golang.org/x/image/draw"
	"golang.org/x/image/font"
	"golang.org/x/image/font/gofont/gobold"
	"golang.org/x/image/font/gofont/gomedium"
	"golang.org/x/image/font/opentype"
	"golang.org/x/image/math/fixed"
	"gorm.io/gorm"
)

type shareTheme struct{ bg, ink, muted, accent, accentInk string }

var shareThemes = map[string]shareTheme{
	"costa":   {"#eef4eb", "#194e47", "#557169", "#194e47", "#ffffff"},
	"arena":   {"#f8efe2", "#5b3226", "#8a6455", "#b4532a", "#ffffff"},
	"noche":   {"#16161d", "#ece7ff", "#a59fbf", "#b9a6ff", "#16161d"},
	"lienzo":  {"#ffffff", "#111111", "#6b6b6b", "#111111", "#ffffff"},
	"rosa":    {"#fff3f5", "#4a1d2b", "#8c5866", "#db2763", "#ffffff"},
	"sol":     {"#fff8e6", "#33270a", "#7a6634", "#f2a90c", "#241a00"},
	"cielo":   {"#eff6ff", "#183758", "#4d6680", "#245fa3", "#ffffff"},
	"lavanda": {"#f6f1fb", "#402c52", "#6c5779", "#714497", "#ffffff"},
	"bosque":  {"#10251f", "#e8f7eb", "#adc8b7", "#a2deb2", "#153220"},
}

func themeFor(s shop) shareTheme {
	t, ok := shareThemes[s.Theme]
	if !ok {
		t = shareThemes["costa"]
	}
	if s.Style.BgColor != "" {
		t.bg = s.Style.BgColor
	}
	if s.Style.InkColor != "" {
		t.ink = s.Style.InkColor
	}
	if s.AccentColor != "" {
		t.accent = s.AccentColor
		t.accentInk = readableOn(s.AccentColor)
	}
	if contrast(t.ink, t.bg) < 4.5 {
		t.ink = readableOn(t.bg)
	}
	if contrast(t.muted, t.bg) < 4.5 {
		t.muted = t.ink
	}
	return t
}

func hexColor(raw string) color.RGBA {
	raw = strings.TrimPrefix(raw, "#")
	if len(raw) == 3 {
		raw = string([]byte{raw[0], raw[0], raw[1], raw[1], raw[2], raw[2]})
	}
	v, err := strconv.ParseUint(raw, 16, 32)
	if err != nil || len(raw) != 6 {
		return color.RGBA{0, 0, 0, 255}
	}
	return color.RGBA{uint8(v >> 16), uint8(v >> 8), uint8(v), 255}
}

func luminance(hex string) float64 {
	c := hexColor(hex)
	lin := func(v uint8) float64 {
		f := float64(v) / 255
		if f <= 0.03928 {
			return f / 12.92
		}
		return math.Pow((f+0.055)/1.055, 2.4)
	}
	return 0.2126*lin(c.R) + 0.7152*lin(c.G) + 0.0722*lin(c.B)
}

func contrast(a, b string) float64 {
	la, lb := luminance(a), luminance(b)
	return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)
}

func readableOn(bg string) string {
	l := luminance(bg)
	if (l+0.05)/0.05 > 1.05/(l+0.05) {
		return "#111111"
	}
	return "#ffffff"
}

var (
	boldFont, _   = opentype.Parse(gobold.TTF)
	mediumFont, _ = opentype.Parse(gomedium.TTF)
)

func face(f *opentype.Font, size float64) font.Face {
	ff, _ := opentype.NewFace(f, &opentype.FaceOptions{Size: size, DPI: 72, Hinting: font.HintingFull})
	return ff
}

func wrapText(f font.Face, text string, width int, maxLines int) []string {
	words := strings.Fields(text)
	var lines []string
	line := ""
	limit := fixed.I(width)
	for _, word := range words {
		candidate := strings.TrimSpace(line + " " + word)
		if font.MeasureString(f, candidate) <= limit || line == "" {
			line = candidate
			continue
		}
		lines = append(lines, line)
		line = word
		if len(lines) == maxLines {
			last := lines[maxLines-1]
			for font.MeasureString(f, last+"…") > limit && len(last) > 0 {
				last = strings.TrimRightFunc(last[:len(last)-1], unicode.IsSpace)
			}
			lines[maxLines-1] = last + "…"
			return lines
		}
	}
	if line != "" {
		lines = append(lines, line)
	}
	for i, l := range lines {
		for font.MeasureString(f, l) > limit && len(l) > 1 {
			l = l[:len(l)-1]
			lines[i] = l + "…"
		}
	}
	return lines
}

func drawText(dst draw.Image, f font.Face, c color.Color, x, y int, text string) {
	d := font.Drawer{Dst: dst, Src: image.NewUniform(c), Face: f, Dot: fixed.P(x, y)}
	d.DrawString(text)
}

type circle struct {
	center image.Point
	r      int
}

func (c circle) ColorModel() color.Model { return color.AlphaModel }
func (c circle) Bounds() image.Rectangle {
	return image.Rect(c.center.X-c.r, c.center.Y-c.r, c.center.X+c.r, c.center.Y+c.r)
}
func (c circle) At(x, y int) color.Color {
	dx, dy := float64(x-c.center.X)+0.5, float64(y-c.center.Y)+0.5
	d := dx*dx + dy*dy
	r := float64(c.r)
	switch {
	case d <= (r-1)*(r-1):
		return color.Alpha{255}
	case d >= r*r:
		return color.Alpha{0}
	default:
		return color.Alpha{uint8(255 * (r*r - d) / (r*r - (r-1)*(r-1)))}
	}
}

func squareLogo(s shop, size int) image.Image {
	name, ok := strings.CutPrefix(s.LogoURL, "/media/")
	if !ok || !mediaName.MatchString(name) {
		return nil
	}
	data, err := os.ReadFile(filepath.Join(uploadDir(), name))
	if err != nil {
		return nil
	}
	cfg, _, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || cfg.Width*cfg.Height > maxDecodePixels {
		return nil
	}
	src, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil
	}
	b := src.Bounds()
	side := min(b.Dx(), b.Dy())
	crop := image.Rect(b.Min.X+(b.Dx()-side)/2, b.Min.Y+(b.Dy()-side)/2, 0, 0)
	crop.Max = crop.Min.Add(image.Pt(side, side))
	dst := image.NewNRGBA(image.Rect(0, 0, size, size))
	xdraw.CatmullRom.Scale(dst, dst.Bounds(), src, crop, draw.Src, nil)
	return orient(dst, jpegOrientation(data))
}

func initials(name string) string {
	var out []rune
	for _, word := range strings.Fields(name) {
		for _, r := range word {
			if unicode.IsLetter(r) || unicode.IsDigit(r) {
				out = append(out, unicode.ToUpper(r))
				break
			}
		}
		if len(out) == 2 {
			break
		}
	}
	if len(out) == 0 {
		return "V"
	}
	return string(out)
}

func drawInitials(dst draw.Image, t shareTheme, name string, center image.Point, r int) {
	draw.DrawMask(dst, dst.Bounds(), image.NewUniform(hexColor(t.accent)), image.Point{}, circle{center, r}, image.Point{}, draw.Over)
	text := initials(name)
	f := face(boldFont, float64(r)*0.8)
	width := font.MeasureString(f, text).Ceil()
	m := f.Metrics()
	h := (m.Ascent - m.Descent/2).Ceil()
	drawText(dst, f, hexColor(t.accentInk), center.X-width/2, center.Y+h/2-r/12, text)
}

func shareCard(s shop) ([]byte, error) {
	t := themeFor(s)
	img := image.NewRGBA(image.Rect(0, 0, 1200, 630))
	draw.Draw(img, img.Bounds(), image.NewUniform(hexColor(t.bg)), image.Point{}, draw.Src)
	draw.Draw(img, image.Rect(0, 600, 1200, 630), image.NewUniform(hexColor(t.accent)), image.Point{}, draw.Src)

	const pad = 88
	avatar := image.Pt(pad+70, 160)
	if logo := squareLogo(s, 140); logo != nil {
		draw.DrawMask(img, image.Rect(pad, 90, pad+140, 230), logo, image.Point{}, circle{image.Pt(70, 70), 70}, image.Point{}, draw.Over)
	} else {
		drawInitials(img, t, s.Name, avatar, 70)
	}

	title := face(boldFont, 78)
	y := 340
	titleLines := wrapText(title, s.Name, 1200-2*pad, 2)
	for _, line := range titleLines {
		drawText(img, title, hexColor(t.ink), pad, y, line)
		y += 88
	}
	if desc := strings.TrimSpace(s.Description); desc != "" {
		body := face(mediumFont, 34)
		y += 4
		for _, line := range wrapText(body, desc, 1200-2*pad, 3-len(titleLines)) {
			drawText(img, body, hexColor(t.muted), pad, y, line)
			y += 46
		}
	}
	foot := face(mediumFont, 28)
	drawText(img, foot, hexColor(t.muted), pad, 560, "/tienda/"+s.Slug)
	brand := "vitrina"
	if !s.HideBranding {
		drawText(img, foot, hexColor(t.muted), 1200-pad-font.MeasureString(foot, brand).Ceil(), 560, brand)
	}

	var buf bytes.Buffer
	err := (&png.Encoder{CompressionLevel: png.BestSpeed}).Encode(&buf, img)
	return buf.Bytes(), err
}

func appIcon(s shop, size int) ([]byte, error) {
	t := themeFor(s)
	img := image.NewRGBA(image.Rect(0, 0, size, size))
	if logo := squareLogo(s, size); logo != nil {
		draw.Draw(img, img.Bounds(), image.NewUniform(color.White), image.Point{}, draw.Src)
		draw.Draw(img, img.Bounds(), logo, image.Point{}, draw.Over)
	} else {
		draw.Draw(img, img.Bounds(), image.NewUniform(hexColor(t.accent)), image.Point{}, draw.Src)
		drawInitials(img, t, s.Name, image.Pt(size/2, size/2), size*2/5)
	}
	var buf bytes.Buffer
	err := png.Encode(&buf, img)
	return buf.Bytes(), err
}

func shareVersion(s shop, kind string) string {
	sum := sha256.Sum256(fmt.Appendf(nil, "%s|%s|%s|%s|%s|%s|%s|%s|%s|%t", kind, s.Name, s.Description, s.Theme, s.AccentColor, s.Style.BgColor, s.Style.InkColor, s.LogoURL, s.Slug, s.HideBranding))
	return `"` + hex.EncodeToString(sum[:8]) + `"`
}

func shareRoutes(mux *http.ServeMux, db *gorm.DB) {
	serve := func(w http.ResponseWriter, r *http.Request, etag string, render func() ([]byte, error)) {
		w.Header().Set("ETag", etag)
		w.Header().Set("Cache-Control", "public, max-age=3600")
		if r.Header.Get("If-None-Match") == etag {
			w.WriteHeader(http.StatusNotModified)
			return
		}
		data, err := render()
		if err != nil {
			writeError(w, err)
			return
		}
		w.Header().Set("Content-Type", "image/png")
		w.Write(data)
	}
	load := func(w http.ResponseWriter, r *http.Request) (shop, bool) {
		var s shop
		slug := r.PathValue("slug")
		if !validSlug(slug) {
			http.NotFound(w, r)
			return s, false
		}
		if err := db.WithContext(r.Context()).Omit("Products").Take(&s, "slug = ?", slug).Error; err != nil {
			writeError(w, err)
			return s, false
		}
		return s, true
	}
	mux.HandleFunc("GET /api/shops/{slug}/share.png", func(w http.ResponseWriter, r *http.Request) {
		if s, ok := load(w, r); ok {
			serve(w, r, shareVersion(s, "card"), func() ([]byte, error) { return shareCard(s) })
		}
	})
	mux.HandleFunc("GET /api/shops/{slug}/icon.png", func(w http.ResponseWriter, r *http.Request) {
		size := 192
		switch r.URL.Query().Get("size") {
		case "512":
			size = 512
		case "180":
			size = 180
		}
		if s, ok := load(w, r); ok {
			serve(w, r, shareVersion(s, "icon"+strconv.Itoa(size)), func() ([]byte, error) { return appIcon(s, size) })
		}
	})
}
