package uploads

import (
	"bytes"
	"errors"
	"fmt"
	"image"
	"image/draw"
	"image/jpeg"
	"image/png"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/YinXuanYX/slop2jail/internal/auth"
)

const (
	MaxBytes      = 5 * 1024 * 1024 // 5 MB
	MaxInputDim   = 4096
	MaxOutputDim  = 640
)

// Store handles validating, metadata-stripping (via decode + re-encode), and saving
// profile photos outside the static web root.
type Store struct {
	Dir string
}

func NewStore(dir string) (*Store, error) {
	if err := os.MkdirAll(dir, 0o750); err != nil {
		return nil, err
	}
	s := &Store{Dir: dir}
	s.removeUnfinishedChatFiles()
	return s, nil
}

// SaveAvatar validates bytes, magic header, dimensions, resizes if needed,
// and re-encodes as a clean JPEG/PNG (stripping all EXIF/GPS/XMP metadata).
func (s *Store) SaveAvatar(r io.Reader) (string, error) {
	raw, err := io.ReadAll(io.LimitReader(r, MaxBytes+1))
	if err != nil {
		return "", err
	}
	if len(raw) == 0 {
		return "", errors.New("empty image upload")
	}
	if len(raw) > MaxBytes {
		return "", fmt.Errorf("image exceeds maximum size of %d MB", MaxBytes/(1024*1024))
	}

	mimeType := http.DetectContentType(raw)
	if mimeType != "image/jpeg" && mimeType != "image/png" {
		return "", errors.New("only JPEG and PNG images are supported")
	}

	cfg, format, err := image.DecodeConfig(bytes.NewReader(raw))
	if err != nil {
		return "", errors.New("invalid or corrupted image file")
	}
	if cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width > MaxInputDim || cfg.Height > MaxInputDim {
		return "", fmt.Errorf("image dimensions must be between 1x1 and %dx%d", MaxInputDim, MaxInputDim)
	}

	img, _, err := image.Decode(bytes.NewReader(raw))
	if err != nil {
		return "", errors.New("failed to decode image")
	}

	// Downscale if larger than MaxOutputDim using clean nearest/box sampling to keep binary pure-Go & lean.
	if cfg.Width > MaxOutputDim || cfg.Height > MaxOutputDim {
		img = downscale(img, MaxOutputDim)
	}

	var out bytes.Buffer
	ext := ".jpg"
	if format == "png" {
		ext = ".png"
		if err := png.Encode(&out, img); err != nil {
			return "", err
		}
	} else {
		if err := jpeg.Encode(&out, img, &jpeg.Options{Quality: 85}); err != nil {
			return "", err
		}
	}

	filename := auth.NewID("av") + ext
	dest := filepath.Join(s.Dir, filename)
	if err := os.WriteFile(dest, out.Bytes(), 0o640); err != nil {
		return "", err
	}
	return filename, nil
}

func (s *Store) Open(filename string) (string, string, error) {
	clean := filepath.Base(filename)
	if clean == "." || clean == ".." || strings.ContainsAny(clean, `/\`) || clean != filename {
		return "", "", errors.New("invalid avatar filename")
	}
	full := filepath.Join(s.Dir, clean)
	if _, err := os.Stat(full); err != nil {
		return "", "", err
	}
	ct := "image/jpeg"
	if strings.HasSuffix(clean, ".png") {
		ct = "image/png"
	}
	return full, ct, nil
}

func (s *Store) Delete(filename string) {
	if filename == "" {
		return
	}
	clean := filepath.Base(filename)
	if clean != filename || clean == "." || clean == ".." {
		return
	}
	_ = os.Remove(filepath.Join(s.Dir, clean))
}

func downscale(src image.Image, maxDim int) image.Image {
	b := src.Bounds()
	w, h := b.Dx(), b.Dy()
	var nw, nh int
	if w >= h {
		nw = maxDim
		nh = max(1, (h*maxDim)/w)
	} else {
		nh = maxDim
		nw = max(1, (w*maxDim)/h)
	}
	dst := image.NewRGBA(image.Rect(0, 0, nw, nh))
	for y := 0; y < nh; y++ {
		sy := b.Min.Y + (y*h)/nh
		for x := 0; x < nw; x++ {
			sx := b.Min.X + (x*w)/nw
			dst.Set(x, y, src.At(sx, sy))
		}
	}
	// Copy through draw to ensure standard RGBA stride
	out := image.NewRGBA(dst.Bounds())
	draw.Draw(out, out.Bounds(), dst, image.Point{}, draw.Src)
	return out
}
