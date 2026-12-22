package uploads

import (
	"image"
	_ "image/gif"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/YinXuanYX/slop2jail/internal/auth"
)

// partSuffix marks a file whose message has not been sent yet.
const partSuffix = ".part"

// ChatFile describes stored bytes. Width and Height are zero unless the file is an image.
type ChatFile struct {
	ID     string
	Mime   string
	Size   int64
	Width  int
	Height int
}

// SaveChatFile streams src to disk unchanged. The file stays provisional until KeepChatFile.
func (s *Store) SaveChatFile(src io.Reader, claimedType string) (ChatFile, error) {
	f := ChatFile{ID: auth.NewID("att")}
	dst, err := os.OpenFile(s.ChatFilePath(f.ID)+partSuffix, os.O_RDWR|os.O_CREATE|os.O_EXCL, 0o640)
	if err != nil {
		return f, err
	}
	f.Size, err = io.Copy(dst, src)
	if err == nil {
		err = f.inspect(dst, claimedType)
	}
	if closeErr := dst.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		s.DeleteChatFile(f.ID)
	}
	return f, err
}

// inspect reads only the start of the file, because decoding a large photo could exhaust the Pi's memory.
func (f *ChatFile) inspect(file *os.File, claimedType string) error {
	head := make([]byte, 512)
	n, err := file.ReadAt(head, 0)
	if err != nil && err != io.EOF {
		return err
	}
	f.Mime = "application/octet-stream"
	sniffed := http.DetectContentType(head[:n])
	switch {
	case sniffed == "image/jpeg" || sniffed == "image/png" || sniffed == "image/gif":
		if _, err := file.Seek(0, io.SeekStart); err != nil {
			return err
		}
		if cfg, _, err := image.DecodeConfig(file); err == nil && cfg.Width > 0 && cfg.Height > 0 {
			f.Mime, f.Width, f.Height = sniffed, cfg.Width, cfg.Height
		}
	case claimedType == "video/quicktime":
		// iPhone videos. The container is close enough to MP4, and Chrome only tries to play it under that name.
		f.Mime = "video/mp4"
	case strings.HasPrefix(sniffed, "video/"):
		f.Mime = sniffed
	case strings.HasPrefix(claimedType, "video/"):
		f.Mime = claimedType
	}
	return nil
}

func (s *Store) KeepChatFile(id string) error {
	return os.Rename(s.ChatFilePath(id)+partSuffix, s.ChatFilePath(id))
}

func (s *Store) DeleteChatFile(id string) {
	_ = os.Remove(s.ChatFilePath(id) + partSuffix)
	_ = os.Remove(s.ChatFilePath(id))
}

// removeUnfinishedChatFiles clears uploads that a restart or power cut interrupted.
func (s *Store) removeUnfinishedChatFiles() {
	parts, _ := filepath.Glob(filepath.Join(s.Dir, "att_*"+partSuffix))
	for _, part := range parts {
		_ = os.Remove(part)
	}
}

// ChatFilePath returns where an attachment id that came from the database is stored.
func (s *Store) ChatFilePath(id string) string {
	return filepath.Join(s.Dir, filepath.Base(id))
}
