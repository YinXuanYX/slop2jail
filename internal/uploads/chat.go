package uploads

import (
	"fmt"
	"image"
	_ "image/gif"
	"io"
	"net/http"
	"os"
	"path/filepath"

	"github.com/YinXuanYX/slop2jail/internal/auth"
)

const MaxChatFileBytes = 10 * 1024 * 1024

// ChatFile describes stored bytes. Width and Height are zero unless the file is an inline image.
type ChatFile struct {
	ID     string
	Mime   string
	Size   int64
	Width  int
	Height int
}

// SaveChatFile stores the bytes unchanged. The type comes from the content, never from the sender's claim,
// and only image headers are read, because decoding a large photo could exhaust the Pi's memory limit.
func (s *Store) SaveChatFile(src io.ReadSeeker) (ChatFile, error) {
	f := ChatFile{ID: auth.NewID("att"), Mime: "application/octet-stream"}

	head := make([]byte, 512)
	n, err := io.ReadFull(src, head)
	if err != nil && err != io.ErrUnexpectedEOF {
		return f, fmt.Errorf("read upload: %w", err)
	}
	switch sniffed := http.DetectContentType(head[:n]); sniffed {
	case "image/jpeg", "image/png", "image/gif":
		if _, err := src.Seek(0, io.SeekStart); err != nil {
			return f, err
		}
		if cfg, _, err := image.DecodeConfig(src); err == nil && cfg.Width > 0 && cfg.Height > 0 {
			f.Mime, f.Width, f.Height = sniffed, cfg.Width, cfg.Height
		}
	}
	if _, err := src.Seek(0, io.SeekStart); err != nil {
		return f, err
	}

	dst, err := os.OpenFile(filepath.Join(s.Dir, f.ID), os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o640)
	if err != nil {
		return f, err
	}
	f.Size, err = io.Copy(dst, src)
	if closeErr := dst.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		s.Delete(f.ID)
	}
	return f, err
}

// ChatFilePath returns where an attachment id that came from the database is stored.
func (s *Store) ChatFilePath(id string) string {
	return filepath.Join(s.Dir, filepath.Base(id))
}
