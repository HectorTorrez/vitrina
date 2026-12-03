package main

import (
	"bytes"
	"encoding/binary"
	"errors"
	"fmt"
	"image"
	"image/draw"
	_ "image/gif"
	"image/jpeg"
	"image/png"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strconv"

	xdraw "golang.org/x/image/draw"
	_ "golang.org/x/image/webp"
	"golang.org/x/sync/singleflight"
)

var variantWidths = []int{160, 320, 480, 640, 960, 1280, 1600}

var pregenerateWidths = []int{320, 640, 1280}

const maxDecodePixels = 50_000_000

var (
	variantGroup singleflight.Group
	variantSlots = make(chan struct{}, 2)
	errNoVariant = errors.New("no variant")
)

func variantDir(dir string) string { return filepath.Join(dir, "variants") }

func variantPath(dir, name string, width int) string {
	return filepath.Join(variantDir(dir), name+".w"+strconv.Itoa(width))
}

func parseVariantWidth(raw string) (int, bool) {
	width, err := strconv.Atoi(raw)
	return width, err == nil && slices.Contains(variantWidths, width)
}

func ensureVariant(dir, name string, width int) (string, error) {
	path := variantPath(dir, name, width)
	if _, err := os.Stat(path); err == nil {
		return path, nil
	}
	_, err, _ := variantGroup.Do(path, func() (any, error) {
		if _, err := os.Stat(path); err == nil {
			return nil, nil
		}
		variantSlots <- struct{}{}
		defer func() { <-variantSlots }()
		return nil, writeVariant(dir, name, width, path)
	})
	if err != nil {
		return "", err
	}
	return path, nil
}

func writeVariant(dir, name string, width int, path string) error {
	if filepath.Ext(name) == ".gif" {
		return errNoVariant
	}
	data, err := os.ReadFile(filepath.Join(dir, name))
	if err != nil {
		return err
	}
	encoded, err := resizeImage(data, width)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(variantDir(dir), 0o755); err != nil {
		return err
	}
	tmp, err := os.CreateTemp(variantDir(dir), ".variant-*")
	if err != nil {
		return err
	}
	_, err = tmp.Write(encoded)
	if closeErr := tmp.Close(); err == nil {
		err = closeErr
	}
	if err == nil {
		err = os.Rename(tmp.Name(), path)
	}
	if err != nil {
		os.Remove(tmp.Name())
	}
	return err
}

func resizeImage(data []byte, width int) ([]byte, error) {
	config, _, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	if config.Width*config.Height > maxDecodePixels {
		return nil, errNoVariant
	}
	orientation := jpegOrientation(data)
	srcW, srcH := config.Width, config.Height
	if orientation >= 5 {
		srcW, srcH = srcH, srcW
	}
	if srcW <= width {
		return nil, errNoVariant
	}
	src, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	height := max(1, (srcH*width+srcW/2)/srcW)
	dstW, dstH := width, height
	if orientation >= 5 {
		dstW, dstH = height, width
	}
	if b := src.Bounds(); b.Dx() > 2*dstW {
		half := image.NewNRGBA(image.Rect(0, 0, 2*dstW, max(1, b.Dy()*2*dstW/b.Dx())))
		xdraw.ApproxBiLinear.Scale(half, half.Bounds(), src, b, draw.Src, nil)
		src = half
	}
	scaled := image.NewNRGBA(image.Rect(0, 0, dstW, dstH))
	xdraw.CatmullRom.Scale(scaled, scaled.Bounds(), src, src.Bounds(), draw.Src, nil)
	out := orient(scaled, orientation)

	var buf bytes.Buffer
	if out.Opaque() {
		err = jpeg.Encode(&buf, out, &jpeg.Options{Quality: 80})
	} else {
		err = (&png.Encoder{CompressionLevel: png.BestSpeed}).Encode(&buf, out)
	}
	return buf.Bytes(), err
}

func jpegOrientation(data []byte) int {
	if len(data) < 4 || data[0] != 0xFF || data[1] != 0xD8 {
		return 1
	}
	for i := 2; i+4 <= len(data); {
		if data[i] != 0xFF {
			return 1
		}
		marker := data[i+1]
		if marker == 0xD9 || marker == 0xDA {
			return 1
		}
		size := int(binary.BigEndian.Uint16(data[i+2:]))
		end := i + 2 + size
		if size < 2 || end > len(data) {
			return 1
		}
		if marker == 0xE1 {
			if o := exifOrientation(data[i+4 : end]); o != 0 {
				return o
			}
		}
		i = end
	}
	return 1
}

func exifOrientation(seg []byte) int {
	if len(seg) < 14 || string(seg[:6]) != "Exif\x00\x00" {
		return 0
	}
	tiff := seg[6:]
	var order binary.ByteOrder
	switch string(tiff[:2]) {
	case "II":
		order = binary.LittleEndian
	case "MM":
		order = binary.BigEndian
	default:
		return 0
	}
	ifd := int(order.Uint32(tiff[4:]))
	if ifd+2 > len(tiff) {
		return 0
	}
	count := int(order.Uint16(tiff[ifd:]))
	for n := range count {
		entry := ifd + 2 + n*12
		if entry+12 > len(tiff) {
			return 0
		}
		if order.Uint16(tiff[entry:]) == 0x0112 {
			o := int(order.Uint16(tiff[entry+8:]))
			if o >= 1 && o <= 8 {
				return o
			}
			return 0
		}
	}
	return 0
}

func orient(src *image.NRGBA, o int) *image.NRGBA {
	if o <= 1 || o > 8 {
		return src
	}
	w, h := src.Bounds().Dx(), src.Bounds().Dy()
	dw, dh := w, h
	if o >= 5 {
		dw, dh = h, w
	}
	dst := image.NewNRGBA(image.Rect(0, 0, dw, dh))
	for y := range h {
		for x := range w {
			var dx, dy int
			switch o {
			case 2:
				dx, dy = w-1-x, y
			case 3:
				dx, dy = w-1-x, h-1-y
			case 4:
				dx, dy = x, h-1-y
			case 5:
				dx, dy = y, x
			case 6:
				dx, dy = h-1-y, x
			case 7:
				dx, dy = h-1-y, w-1-x
			case 8:
				dx, dy = y, w-1-x
			}
			si := src.PixOffset(x, y)
			di := dst.PixOffset(dx, dy)
			copy(dst.Pix[di:di+4], src.Pix[si:si+4])
		}
	}
	return dst
}

func pregenerateVariants(dir, name string) {
	for _, width := range pregenerateWidths {
		if _, err := ensureVariant(dir, name, width); err != nil {
			if !errors.Is(err, errNoVariant) {
				log.Printf("miniatura %s a %dpx: %v", name, width, err)
			}
			return
		}
	}
}

func serveVariant(w http.ResponseWriter, r *http.Request, dir, name string, width int) bool {
	path, err := ensureVariant(dir, name, width)
	if err != nil {
		if !errors.Is(err, errNoVariant) {
			log.Print(fmt.Errorf("miniatura %s a %dpx: %w", name, width, err))
		}
		return false
	}
	file, err := os.Open(path)
	if err != nil {
		return false
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil {
		return false
	}
	head := make([]byte, 512)
	n, _ := file.Read(head)
	if _, err := file.Seek(0, 0); err != nil {
		return false
	}
	w.Header().Set("Content-Type", http.DetectContentType(head[:n]))
	writeMediaHeaders(w)
	http.ServeContent(w, r, "", info.ModTime(), file)
	return true
}
