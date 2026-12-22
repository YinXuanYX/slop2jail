package api_test

import (
	"bytes"
	"encoding/json"
	"fmt"
	"image"
	"image/png"
	"io"
	"mime"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/YinXuanYX/slop2jail/internal/auth"
)

type testFile struct {
	name string
	data []byte
}

func (c *testClient) sayWithFiles(body string, files ...testFile) (int, map[string]any) {
	c.t.Helper()
	var buf bytes.Buffer
	form := multipart.NewWriter(&buf)
	_ = form.WriteField("body", body)
	for _, f := range files {
		header := textproto.MIMEHeader{}
		header.Set("Content-Disposition", mime.FormatMediaType("form-data", map[string]string{"name": "files", "filename": f.name}))
		header.Set("Content-Type", "application/octet-stream")
		if strings.HasSuffix(f.name, ".MOV") {
			header.Set("Content-Type", "video/quicktime")
		}
		part, _ := form.CreatePart(header)
		_, _ = part.Write(f.data)
	}
	_ = form.Close()
	req, _ := http.NewRequest(http.MethodPost, c.base+"/api/chat", &buf)
	req.Header.Set("Content-Type", form.FormDataContentType())
	req.Header.Set(auth.CSRFHeaderName, c.csrf)
	resp, err := c.http.Do(req)
	if err != nil {
		c.t.Fatalf("send files: %v", err)
	}
	defer resp.Body.Close()
	var out map[string]any
	_ = json.NewDecoder(resp.Body).Decode(&out)
	return resp.StatusCode, out
}

func (c *testClient) download(url string) (*http.Response, []byte) {
	c.t.Helper()
	resp, err := c.http.Get(c.base + url)
	if err != nil {
		c.t.Fatalf("download %s: %v", url, err)
	}
	defer resp.Body.Close()
	data, _ := io.ReadAll(resp.Body)
	return resp, data
}

func TestChatAttachments(t *testing.T) {
	env := newTestEnv(t)
	env.createMemberDirect("a", "A", "member", "MemberPass123!")
	env.createMemberDirect("b", "B", "member", "MemberPass123!")
	a, b := env.newClient(), env.newClient()
	a.login("a", "MemberPass123!")
	b.login("b", "MemberPass123!")

	var photo bytes.Buffer
	_ = png.Encode(&photo, image.NewRGBA(image.Rect(0, 0, 30, 20)))
	page := []byte("<!DOCTYPE html><script>alert(1)</script>")

	// The page claims to be a picture. A message may consist of files alone.
	code, res := a.sayWithFiles("", testFile{"旅行.png", photo.Bytes()}, testFile{"fake.png", page})
	if code != http.StatusCreated {
		t.Fatalf("send returned %d %v", code, res)
	}
	got, _ := b.chat("")
	files := got[0]["attachments"].([]any)
	if len(files) != 2 {
		t.Fatalf("b sees attachments %v, want 2", files)
	}
	pic, fake := files[0].(map[string]any), files[1].(map[string]any)
	if pic["name"] != "旅行.png" || pic["width"] != 30.0 || pic["height"] != 20.0 {
		t.Fatalf("image attachment = %v", pic)
	}
	if _, inline := fake["width"]; inline {
		t.Fatalf("a web page was accepted as an image: %v", fake)
	}

	resp, data := b.download(pic["url"].(string))
	if !bytes.Equal(data, photo.Bytes()) || resp.Header.Get("Content-Type") != "image/png" {
		t.Fatalf("image came back as %d bytes of %s", len(data), resp.Header.Get("Content-Type"))
	}
	resp, data = b.download(fake["url"].(string))
	if !bytes.Equal(data, page) || resp.Header.Get("Content-Type") != "application/octet-stream" ||
		!strings.HasPrefix(resp.Header.Get("Content-Disposition"), "attachment") {
		t.Fatalf("a web page must only be downloadable, got headers %v", resp.Header)
	}
	if resp, _ := env.newClient().download(pic["url"].(string)); resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("signed-out download returned %d, want 401", resp.StatusCode)
	}

	if code, _ := a.sayWithFiles(""); code != http.StatusBadRequest {
		t.Fatalf("empty message returned %d, want 400", code)
	}

	// Neither size nor count is limited.
	many := []testFile{{"big.bin", make([]byte, 40<<20)}}
	for i := range 12 {
		many = append(many, testFile{fmt.Sprintf("%d.txt", i), []byte("x")})
	}
	code, res = a.sayWithFiles("many", many...)
	if code != http.StatusCreated {
		t.Fatalf("40 MB and 12 more files returned %d %v", code, res)
	}
	big := res["message"].(map[string]any)["attachments"].([]any)
	if len(big) != 13 || big[0].(map[string]any)["size"] != float64(40<<20) {
		t.Fatalf("stored %d files, first %v", len(big), big[0])
	}

	// Deleting a message removes its files from disk too. Rejected uploads left none behind.
	sent, _ := a.chat("")
	for _, m := range sent {
		if resp, _ := a.doJSON(http.MethodDelete, fmt.Sprintf("/api/chat/%.0f", m["id"]), nil); resp.StatusCode != http.StatusOK {
			t.Fatalf("delete returned %d", resp.StatusCode)
		}
	}
	if resp, _ := b.download(pic["url"].(string)); resp.StatusCode != http.StatusNotFound {
		t.Fatalf("deleted image returned %d, want 404", resp.StatusCode)
	}
	left, err := os.ReadDir(filepath.Join(env.dir, "uploads"))
	if err != nil || len(left) != 0 {
		t.Fatalf("files left on disk: %v %v", left, err)
	}
}

func TestChatVideosPlayInTheBrowser(t *testing.T) {
	env := newTestEnv(t)
	env.createMemberDirect("a", "A", "member", "MemberPass123!")
	a := env.newClient()
	a.login("a", "MemberPass123!")

	// An iPhone recording: QuickTime brand, which must still be offered as something Chrome plays.
	movie := append([]byte("\x00\x00\x00\x14ftypqt  \x00\x00\x00\x00qt  "), make([]byte, 5000)...)
	code, res := a.sayWithFiles("", testFile{"IMG_7.MOV", movie})
	if code != http.StatusCreated {
		t.Fatalf("send returned %d %v", code, res)
	}
	file := res["message"].(map[string]any)["attachments"].([]any)[0].(map[string]any)
	if file["mime"] != "video/mp4" {
		t.Fatalf("mime = %v, want video/mp4", file["mime"])
	}

	// Safari refuses to play video from a server that ignores ranges.
	req, _ := http.NewRequest(http.MethodGet, a.base+file["url"].(string), nil)
	req.Header.Set("Range", "bytes=4-7")
	resp, err := a.http.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	part, _ := io.ReadAll(resp.Body)
	if resp.StatusCode != http.StatusPartialContent || string(part) != "ftyp" ||
		!strings.HasPrefix(resp.Header.Get("Content-Disposition"), "inline") {
		t.Fatalf("range request returned %d %q %v", resp.StatusCode, part, resp.Header)
	}
}

func TestInterruptedChatUploadLeavesNothingBehind(t *testing.T) {
	env := newTestEnv(t)
	env.createMemberDirect("a", "A", "member", "MemberPass123!")
	a := env.newClient()
	a.login("a", "MemberPass123!")

	body, send := io.Pipe()
	form := multipart.NewWriter(send)
	go func() {
		done, _ := form.CreateFormFile("files", "first.bin")
		_, _ = done.Write(make([]byte, 100_000))
		cut, _ := form.CreateFormFile("files", "second.bin")
		_, _ = cut.Write(make([]byte, 100_000))
		_ = send.CloseWithError(io.ErrUnexpectedEOF)
	}()
	req, _ := http.NewRequest(http.MethodPost, a.base+"/api/chat", body)
	req.Header.Set("Content-Type", form.FormDataContentType())
	req.Header.Set(auth.CSRFHeaderName, a.csrf)
	if resp, err := a.http.Do(req); err == nil {
		_ = resp.Body.Close()
		if resp.StatusCode < 400 {
			t.Fatalf("a cut-off upload returned %d", resp.StatusCode)
		}
	}
	for deadline := time.Now().Add(5 * time.Second); ; time.Sleep(20 * time.Millisecond) {
		left, _ := os.ReadDir(filepath.Join(env.dir, "uploads"))
		if len(left) == 0 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("files left after an interrupted upload: %v", left)
		}
	}
	if messages, _ := a.chat(""); len(messages) != 0 {
		t.Fatalf("a cut-off upload posted a message: %v", messages)
	}
}
