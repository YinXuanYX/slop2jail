package api

import (
	"bytes"
	"fmt"
	"image/png"
	"net/http"
	"slices"
	"strings"

	"github.com/YinXuanYX/slop2jail/internal/auth"
	"github.com/go-chi/chi/v5"
)

// Store the design as a versioned suffix of the existing avatar seed. All profile
// representations already carry this seed, so a shared edit reaches every avatar,
// including collected cards, without changing the original seed or photo.
const avatarStyleSeparator = "|player-v4|"
const avatarStylePrefix = "|player-v"

type avatarOffset struct {
	Size *int `json:"size,omitempty"`
	X    int  `json:"x"`
	Y    int  `json:"y"`
}

var movableFeatures = []string{"hair", "face", "eyes", "nose", "mouth", "glasses", "accessory", "effect", "brows", "cheeks", "beard", "outfit", "earrings", "lashes"}

type avatarStyle struct {
	Lashes     string                  `json:"lashes"`
	Brows      string                  `json:"brows"`
	Iris       string                  `json:"iris"`
	Cheeks     string                  `json:"cheeks"`
	Beard      string                  `json:"beard"`
	Outfit     string                  `json:"outfit"`
	Fabric     string                  `json:"fabric"`
	Earrings   string                  `json:"earrings"`
	Effect     string                  `json:"effect"`
	Positions  map[string]avatarOffset `json:"positions"`
	Accessory  string                  `json:"accessory"`
	Hair       string                  `json:"hair"`
	HairColor  string                  `json:"hairColor"`
	Skin       string                  `json:"skin"`
	Face       string                  `json:"face"`
	Eyes       string                  `json:"eyes"`
	Nose       string                  `json:"nose"`
	Mouth      string                  `json:"mouth"`
	Glasses    string                  `json:"glasses"`
	Background string                  `json:"background"`
}

func (a avatarStyle) valid() bool {
	for feature, offset := range a.Positions {
		if offset.Size != nil && (*offset.Size < 50 || *offset.Size > 150) {
			return false
		}
		if !slices.Contains(movableFeatures, feature) || offset.X < -20 || offset.X > 20 || offset.Y < -20 || offset.Y > 20 {
			return false
		}
	}
	return slices.Contains([]string{"", "none", "natural", "flick", "wispy", "fan", "doll", "glam"}, a.Lashes) &&
		slices.Contains([]string{"", "soft", "straight", "thick", "arched", "angled", "worried", "none", "fine", "willow", "silk", "taper", "lift", "curve"}, a.Brows) &&
		slices.Contains([]string{"", "none", "coffee", "amber", "hazel", "moss", "slate", "onyx"}, a.Iris) &&
		slices.Contains([]string{"", "none", "peach", "rose", "freckles", "moles", "bandage", "flush", "sun", "hearts", "dimple", "glow", "lines", "dust"}, a.Cheeks) &&
		slices.Contains([]string{"", "none", "stubble", "moustache", "goatee", "full"}, a.Beard) &&
		slices.Contains([]string{"", "none", "hoodie", "tee", "jersey", "collar", "denim", "kurung", "batik", "peterpan", "cardigan", "blouse", "lace"}, a.Outfit) &&
		slices.Contains([]string{"", "none", "sage", "ocean", "ink", "honey", "clay", "orchid", "blush", "ivory"}, a.Fabric) &&
		slices.Contains([]string{"", "none", "gold", "pearl", "hoops", "drops", "cherry", "star", "daisy"}, a.Earrings) &&
		slices.Contains([]string{"none", "sparkles", "hearts", "bubbles", "confetti"}, a.Effect) &&
		slices.Contains([]string{"none", "rose", "blue", "clip", "flower", "graphite", "oat", "buds", "wired", "cap", "beanie", "lanyard", "pack", "bow", "pins", "mask", "pencil"}, a.Accessory) &&
		slices.Contains([]string{"short", "parted", "curly", "long", "bun", "buzz", "bald", "bob", "bangs", "waves", "ponytail", "pigtails", "braids", "sidebraid", "spacebuns", "pixie", "tudung", "shawl", "songkok", "fade", "curtains", "hime", "butterfly", "lob", "ringlets", "halfup", "sidepony", "lowtwins", "ribbon", "messybun", "bubble", "jellyfish", "crown", "waterfall", "ballet", "twist", "curlybob", "ribbonbraid"}, a.Hair) &&
		slices.Contains([]string{"none", "black", "brown", "blond", "auburn", "silver", "pink", "espresso", "ash", "chestnut", "salt"}, a.HairColor) &&
		slices.Contains([]string{"none", "fair", "light", "warm", "tan", "brown", "deep", "porcelain", "ivory", "petal", "linen", "peach"}, a.Skin) &&
		slices.Contains([]string{"none", "round", "oval", "square", "heart", "petite", "doll", "vline", "diamond", "sweetheart"}, a.Face) &&
		slices.Contains([]string{"none", "almond", "round", "hooded", "winged", "sleepy", "gentle", "focused", "lash", "happy", "closed", "wink", "squint", "dot", "sparkle", "doe", "siren", "dewy", "kitten", "dreamy", "peach", "puppy", "crescent"}, a.Eyes) &&
		slices.Contains([]string{"none", "button", "straight", "wide", "pointed", "tiny", "upturn", "slope", "heart", "bridge", "round"}, a.Nose) &&
		slices.Contains([]string{"none", "smile", "neutral", "grin", "pout", "open", "smirk", "frown", "laugh", "kiss", "lipstick", "tongue", "gloss", "berry", "cupid", "sweet"}, a.Mouth) &&
		slices.Contains([]string{"none", "round", "square", "cat-eye", "aviator", "sunglasses"}, a.Glasses) &&
		slices.Contains([]string{"none", "auto", "rose", "lavender", "sky", "mint", "peach", "cream", "slate", "midnight"}, a.Background)
}

func (s *Server) handleUpdateAvatarStyle(w http.ResponseWriter, r *http.Request) {
	style := avatarStyle{Effect: "none", Accessory: "none", Glasses: "none", Background: "auto"}
	if err := decodeJSON(r, &style); err != nil || !style.valid() {
		writeError(w, http.StatusBadRequest, "invalid avatar style")
		return
	}
	separator := avatarStyleSeparator
	choices := []string{
		style.Hair, style.HairColor, style.Skin, style.Face, style.Eyes, style.Nose, style.Mouth, style.Glasses, style.Background, style.Accessory, style.Effect,
	}
	extras := []string{style.Brows, style.Iris, style.Cheeks, style.Beard, style.Outfit, style.Fabric, style.Earrings}
	if style.Lashes != "" || strings.Join(extras, "") != "" {
		if slices.Contains(extras, "") {
			writeError(w, 400, "incomplete pixel portrait")
			return
		}
		separator = "|player-v6|"
		choices = append(choices, extras...)
		if style.Lashes != "" {
			separator = "|player-v7|"
			choices = append(choices, style.Lashes)
		}
	}
	suffix := separator + strings.Join(choices, ",")
	for _, feature := range movableFeatures {
		offset := style.Positions[feature]
		if offset.Size != nil && *offset.Size != 100 {
			suffix += fmt.Sprintf(";%s:%d:%d:%d", feature, offset.X, offset.Y, *offset.Size)
		} else if offset.X != 0 || offset.Y != 0 {
			suffix += fmt.Sprintf(";%s:%d:%d", feature, offset.X, offset.Y)
		}
	}
	s.saveAvatarStyle(w, r, suffix, nil)
}

func (s *Server) handleResetAvatarStyle(w http.ResponseWriter, r *http.Request) {
	s.saveAvatarStyle(w, r, "", nil)
}

func (s *Server) saveAvatarStyle(w http.ResponseWriter, r *http.Request, suffix string, portrait []byte) {
	profileID := chi.URLParam(r, "id")
	// The authenticated member may customize any active profile. Editing its
	// identity, uploading photos, and deleting it retain their own permissions.
	ctx := r.Context()
	tx, err := s.Store.DB.BeginTx(ctx, nil)
	if err != nil {
		writeError(w, 500, "failed to start avatar update")
		return
	}
	defer tx.Rollback()
	version := ""
	if portrait != nil {
		version = auth.NewID("art")
		suffix = "|player-v5|" + version
	}
	result, err := tx.ExecContext(ctx, `
		UPDATE profiles
		SET avatar_seed = (CASE
			WHEN instr(avatar_seed, ?) > 0 THEN substr(avatar_seed, 1, instr(avatar_seed, ?) - 1)
			ELSE avatar_seed END) || ?,
			updated_at = ?
		WHERE id = ? AND deleted_at IS NULL
	`, avatarStylePrefix, avatarStylePrefix, suffix, auth.NowUTC(), profileID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save avatar style")
		return
	}
	updated, err := result.RowsAffected()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save avatar style")
		return
	}
	if updated == 0 {
		writeError(w, http.StatusNotFound, "profile not found")
		return
	}
	if portrait != nil {
		_, err = tx.ExecContext(ctx, `INSERT INTO profile_portraits(profile_id,version,png) VALUES(?,?,?)
            ON CONFLICT(profile_id) DO UPDATE SET version=excluded.version,png=excluded.png`, profileID, version, portrait)
	} else {
		_, err = tx.ExecContext(ctx, "DELETE FROM profile_portraits WHERE profile_id=?", profileID)
	}
	if err != nil || tx.Commit() != nil {
		writeError(w, 500, "failed to save portrait")
		return
	}
	s.Hub.Broadcast("profile_updated", profileID)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

// Only accept a small pixel-art canvas. Re-encode to strip metadata and
// trailing data before storing it separately from the protected photo.
func (s *Server) handlePortrait(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 128<<10)
	var request struct {
		Confirmed bool   `json:"permissionConfirmed"`
		PNG       []byte `json:"png"`
	}
	if decodeJSON(r, &request) != nil || !request.Confirmed {
		writeError(w, 400, "Invalid portrait data.")
		return
	}
	config, err := png.DecodeConfig(bytes.NewReader(request.PNG))
	if err != nil || config.Width != 128 || config.Height != 128 {
		writeError(w, 400, "Expected a 128 pixel square PNG.")
		return
	}
	img, err := png.Decode(bytes.NewReader(request.PNG))
	if err != nil {
		writeError(w, 400, "Invalid PNG.")
		return
	}
	palette := make(map[[4]uint32]bool)
	for y := 0; y < 128; y++ {
		for x := 0; x < 128; x++ {
			red, g, b, a := img.At(x, y).RGBA()
			palette[[4]uint32{red, g, b, a}] = true
			if len(palette) > 1024 {
				writeError(w, 400, "Too many colours. Use the original pixel art or a sharper screenshot.")
				return
			}
		}
	}
	var out bytes.Buffer
	if png.Encode(&out, img) != nil {
		writeError(w, 500, "Unable to encode portrait.")
		return
	}
	s.saveAvatarStyle(w, r, "", out.Bytes())
}

func (s *Server) servePortrait(w http.ResponseWriter, r *http.Request) {
	var body []byte
	err := s.Store.DB.QueryRowContext(r.Context(), `SELECT png FROM profile_portraits a
        JOIN profiles p ON p.id=a.profile_id WHERE a.version=? AND p.deleted_at IS NULL`, chi.URLParam(r, "version")).Scan(&body)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "image/png")
	w.Header().Set("Cache-Control", "private, no-cache")
	w.Write(body)
}
