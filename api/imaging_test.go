package main

import (
	"bytes"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func withOrientation(jpg []byte, o uint16) []byte {
	tiff := []byte{'M', 'M', 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, byte(o >> 8), byte(o), 0, 0, 0, 0, 0, 0, 0, 0}
	payload := append([]byte("Exif\x00\x00"), tiff...)
	size := len(payload) + 2
	seg := append([]byte{0xFF, 0xE1, byte(size >> 8), byte(size)}, payload...)
	return append(append(append([]byte{}, jpg[:2]...), seg...), jpg[2:]...)
}

func solidJPEG(t *testing.T, w, h int) []byte {
	t.Helper()
	pic := image.NewRGBA(image.Rect(0, 0, w, h))
	for y := range h {
		for x := range w {
			pic.Set(x, y, color.RGBA{uint8(x), uint8(y), 90, 255})
		}
	}
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, pic, nil); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func TestResizeImage(t *testing.T) {
	src := solidJPEG(t, 800, 400)
	if got := jpegOrientation(withOrientation(src, 6)); got != 6 {
		t.Fatalf("orientation: %d", got)
	}
	out, err := resizeImage(src, 320)
	if err != nil {
		t.Fatal(err)
	}
	cfg, format, err := image.DecodeConfig(bytes.NewReader(out))
	if err != nil || format != "jpeg" || cfg.Width != 320 || cfg.Height != 160 {
		t.Fatalf("landscape: %v %s %dx%d", err, format, cfg.Width, cfg.Height)
	}
	out, err = resizeImage(withOrientation(src, 6), 320)
	if err != nil {
		t.Fatal(err)
	}
	cfg, _, _ = image.DecodeConfig(bytes.NewReader(out))
	if cfg.Width != 320 || cfg.Height != 640 {
		t.Fatalf("rotated: %dx%d", cfg.Width, cfg.Height)
	}
	if _, err := resizeImage(src, 1280); err != errNoVariant {
		t.Fatalf("upscale should be refused: %v", err)
	}

	clear := image.NewNRGBA(image.Rect(0, 0, 700, 700))
	var buf bytes.Buffer
	png.Encode(&buf, clear)
	out, err = resizeImage(buf.Bytes(), 160)
	if _, format, _ := image.DecodeConfig(bytes.NewReader(out)); err != nil || format != "png" {
		t.Fatalf("transparent: %v %s", err, format)
	}
}

func TestMediaVariantEndpoint(t *testing.T) {
	dir := t.TempDir()
	t.Setenv("VITRINA_UPLOAD_DIR", dir)
	name := "abcdefghijklmnopqrstuvwxyz.jpg"
	original := solidJPEG(t, 1000, 500)
	if err := os.WriteFile(filepath.Join(dir, name), original, 0o644); err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	mediaRoutes(mux, nil)
	get := func(query string) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/media/"+name+query, nil))
		return w
	}
	w := get("?w=640")
	cfg, _, err := image.DecodeConfig(bytes.NewReader(w.Body.Bytes()))
	if w.Code != 200 || err != nil || cfg.Width != 640 || w.Header().Get("Content-Type") != "image/jpeg" {
		t.Fatalf("variant: %d %v %d", w.Code, err, cfg.Width)
	}
	if _, err := os.Stat(variantPath(dir, name, 640)); err != nil {
		t.Fatal("variant not cached on disk")
	}
	for _, q := range []string{"?w=700", "?w=1280", ""} {
		if w := get(q); w.Code != 200 || !bytes.Equal(w.Body.Bytes(), original) {
			t.Fatalf("%s should serve the original", q)
		}
	}
	w = httptest.NewRecorder()
	mux.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/media/zzzzzzzzzzzzzzzzzzzzzzzzzz.jpg?w=640", nil))
	if w.Code != 404 {
		t.Fatalf("missing: %d", w.Code)
	}
}
