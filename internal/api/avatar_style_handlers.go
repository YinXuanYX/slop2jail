package api

import (
	"net/http"
	"slices"
	"strings"

	"github.com/YinXuanYX/slop2jail/internal/auth"
	"github.com/go-chi/chi/v5"
)

// Store the design as a versioned suffix of the existing avatar seed. All profile
// representations already carry this seed, so a shared edit reaches every avatar,
// including collected cards, without changing the original seed or photo.
const avatarStyleSeparator = "|player-v3|"
const avatarStylePrefix = "|player-v"

type avatarStyle struct {
	Accessory  string `json:"accessory"`
	Hair       string `json:"hair"`
	HairColor  string `json:"hairColor"`
	Skin       string `json:"skin"`
	Face       string `json:"face"`
	Eyes       string `json:"eyes"`
	Nose       string `json:"nose"`
	Mouth      string `json:"mouth"`
	Glasses    string `json:"glasses"`
	Background string `json:"background"`
}

func (a avatarStyle) valid() bool {
	return slices.Contains([]string{"none", "rose", "blue", "clip", "flower"}, a.Accessory) &&
		slices.Contains([]string{"short", "parted", "curly", "long", "bun", "buzz", "bald", "bob", "bangs", "waves", "ponytail", "pigtails", "braids", "sidebraid", "spacebuns", "pixie", "tudung", "shawl", "songkok", "fade", "curtains"}, a.Hair) &&
		slices.Contains([]string{"black", "brown", "blond", "auburn", "silver", "pink", "espresso", "ash", "chestnut", "salt"}, a.HairColor) &&
		slices.Contains([]string{"fair", "light", "warm", "tan", "brown", "deep"}, a.Skin) &&
		slices.Contains([]string{"round", "oval", "square", "heart"}, a.Face) &&
		slices.Contains([]string{"dot", "round", "almond", "happy", "sleepy", "lash", "sparkle"}, a.Eyes) &&
		slices.Contains([]string{"button", "straight", "wide", "pointed"}, a.Nose) &&
		slices.Contains([]string{"smile", "neutral", "grin", "pout", "open", "smirk", "frown", "laugh", "kiss", "lipstick", "tongue"}, a.Mouth) &&
		slices.Contains([]string{"none", "round", "square", "cat-eye", "aviator", "sunglasses"}, a.Glasses) &&
		slices.Contains([]string{"auto", "rose", "lavender", "sky", "mint", "peach", "cream", "slate", "midnight"}, a.Background)
}

func (s *Server) handleUpdateAvatarStyle(w http.ResponseWriter, r *http.Request) {
	style := avatarStyle{Accessory: "none", Glasses: "none", Background: "auto"}
	if err := decodeJSON(r, &style); err != nil || !style.valid() {
		writeError(w, http.StatusBadRequest, "invalid avatar style")
		return
	}
	suffix := avatarStyleSeparator + strings.Join([]string{
		style.Hair, style.HairColor, style.Skin, style.Face, style.Eyes, style.Nose, style.Mouth, style.Glasses, style.Background, style.Accessory,
	}, ",")
	s.saveAvatarStyle(w, r, suffix)
}

func (s *Server) handleResetAvatarStyle(w http.ResponseWriter, r *http.Request) {
	s.saveAvatarStyle(w, r, "")
}

func (s *Server) saveAvatarStyle(w http.ResponseWriter, r *http.Request, suffix string) {
	profileID := chi.URLParam(r, "id")
	// The authenticated member may customize any active profile. Editing its
	// identity, uploading photos, and deleting it retain their own permissions.
	result, err := s.Store.DB.ExecContext(r.Context(), `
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
	s.Hub.Broadcast("profile_updated", profileID)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}
