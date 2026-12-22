package api_test

import (
	"bytes"
	"encoding/json"
	"fmt"
	"image"
	"image/png"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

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
		part, _ := form.CreateFormFile("files", f.name)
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

	big := make([]byte, 10<<20+1)
	small := testFile{"x.txt", []byte("x")}
	for name, files := range map[string][]testFile{
		"over 10 MB": {{"big.bin", big}},
		"empty file": {{"empty.txt", nil}},
		"five files": {small, small, small, small, small},
		"nothing":    nil,
	} {
		if code, _ := a.sayWithFiles("", files...); code != http.StatusBadRequest {
			t.Fatalf("%s returned %d, want 400", name, code)
		}
	}
	if code, _ := a.sayWithFiles("at the limit", testFile{"max.bin", big[1:]}); code != http.StatusCreated {
		t.Fatalf("exactly 10 MB returned %d, want 201", code)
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
