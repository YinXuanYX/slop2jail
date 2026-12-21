package gacha

import (
	"crypto/rand"
	"encoding/binary"
	"math"
	mathrand "math/rand"
	"time"
)

const (
	FiveStarThreshold = 80.0
	BaseFiveStarRate  = 0.006
	SoftPity5Start    = 74
	SoftPity5Slope    = 0.06
	HardPity5         = 90
	BaseFourStarRate  = 0.051
	SoftPity4Pull     = 9
	SoftPity4Rate     = 0.561
	HardPity4         = 10
)

type BannerKey string

const (
	BannerFeatured BannerKey = "featured"
	BannerStandard BannerKey = "standard"
)

type ProfileCandidate struct {
	ID            string  `json:"id"`
	DisplayName   string  `json:"displayName"`
	Nickname      string  `json:"nickname"`
	Gender        string  `json:"gender"`
	CategoryName  string  `json:"categoryName"`
	CategoryColor string  `json:"categoryColor"`
	AvatarSeed    string  `json:"avatarSeed"`
	HasAvatar     bool    `json:"hasAvatar"`
	AvatarURL     string  `json:"avatarUrl"`
	RatingCount   int64   `json:"ratingCount"`
	Looks         float64 `json:"looks"`
	Competence    float64 `json:"competence"`
	Real          float64 `json:"real"`
	Humble        float64 `json:"humble"`
	Normality     float64 `json:"normality"`
	OverallScore  float64 `json:"overallScore"`
}

type Keepsake struct {
	Key      string `json:"key"`
	Name     string `json:"name"`
	Subtitle string `json:"subtitle"`
	Seed     string `json:"seed"`
}

var Keepsakes = []Keepsake{
	{Key: "receipt_2am", Name: "2AM Supper Receipt", Subtitle: "Faintly smells of garlic fries and questionable decisions.", Seed: "ks-receipt-2am"},
	{Key: "unsent_voicenote", Name: "4-Minute Voice Note", Subtitle: "Starts with 'short story' and never ends.", Seed: "ks-voicenote"},
	{Key: "aux_pass", Name: "Golden Aux Pass", Subtitle: "Grants one unskipped song on the next roadtrip.", Seed: "ks-aux-pass"},
	{Key: "borrowed_hoodie", Name: "Borrowed Hoodie", Subtitle: "Statistically unlikely to return to its original owner.", Seed: "ks-hoodie"},
	{Key: "spare_charger", Name: "12% Battery Lifeline", Subtitle: "A frayed USB-C cable that only charges at a 37° angle.", Seed: "ks-charger"},
	{Key: "gc_screenshot", Name: "Pinned Screenshot", Subtitle: "Preserved forever for future courtroom cross-examination.", Seed: "ks-screenshot"},
	{Key: "tactical_coffee", Name: "Iced Latte Ticket", Subtitle: "Emergency competence boost before 10 AM.", Seed: "ks-coffee"},
	{Key: "mystery_sticker", Name: "Cursed Sticker Pack", Subtitle: "Deployed in group chat at maximum comedic timing.", Seed: "ks-sticker"},
	{Key: "shotgun_token", Name: "Front-Seat Shotgun", Subtitle: "Valid only when called while the car is in sight.", Seed: "ks-shotgun"},
	{Key: "omw_text", Name: "'5 Mins Away' Text", Subtitle: "Sent immediately upon stepping into the shower.", Seed: "ks-omw"},
	{Key: "shared_fries", Name: "Taxed Fries", Subtitle: "Claimed by someone who said they weren't hungry.", Seed: "ks-fries"},
	{Key: "playlist_link", Name: "3AM Playlist Link", Subtitle: "Suspiciously good taste when nobody is looking.", Seed: "ks-playlist"},
	{Key: "inside_joke", Name: "Unexplainable Lore", Subtitle: "Impossible to translate to outsiders without a whiteboard.", Seed: "ks-lore"},
	{Key: "polaroid_proof", Name: "Blurry Polaroid", Subtitle: "Half out of frame, 100% iconic.", Seed: "ks-polaroid"},
}

type PityState struct {
	Banner       BannerKey `json:"banner"`
	Pity5        int       `json:"pity5"`
	Pity4        int       `json:"pity4"`
	Guaranteed5  bool      `json:"guaranteed5"`
	Guaranteed4  bool      `json:"guaranteed4"`
	TotalPulls   int64     `json:"totalPulls"`
	Total5Stars  int64     `json:"total5Stars"`
	Total4Stars  int64     `json:"total4Stars"`
	SoftPity5At  int       `json:"softPity5At"`
	HardPity5At  int       `json:"hardPity5At"`
	HardPity4At  int       `json:"hardPity4At"`
	CurrentRate5 float64   `json:"currentRate5"`
}

type PoolSet struct {
	FiveStars        []ProfileCandidate
	FourStars        []ProfileCandidate
	Featured5        *ProfileCandidate
	Standard5        []ProfileCandidate
	Featured4        []ProfileCandidate
	Standard4        []ProfileCandidate
	Fallback5Star    bool
	Fallback4Star    bool
	RotationWeekLabel string
}

type RollOutcome struct {
	Rarity        int
	ItemKind      string // "profile" or "keepsake"
	Profile       *ProfileCandidate
	Keepsake      *Keepsake
	IsFeatured    bool
	WasGuaranteed bool
	FakeOut       bool
	Pity5AtPull   int
	Pity4AtPull   int
}

type RNG interface {
	Float64() float64
	Intn(n int) int
}

type CryptoSeededRNG struct {
	r *mathrand.Rand
}

func NewCryptoRNG() *CryptoSeededRNG {
	var b [8]byte
	_, _ = rand.Read(b[:])
	seed := int64(binary.LittleEndian.Uint64(b[:]))
	return &CryptoSeededRNG{r: mathrand.New(mathrand.NewSource(seed))}
}

func (c *CryptoSeededRNG) Float64() float64 { return c.r.Float64() }
func (c *CryptoSeededRNG) Intn(n int) int   { return c.r.Intn(n) }

// ComputeOverall returns the equal arithmetic mean of the 5 active attributes, rounded to 1 decimal.
func ComputeOverall(looks, competence, realScore, humble, normality float64) float64 {
	avg := (looks + competence + realScore + humble + normality) / 5.0
	return math.Round(avg*10.0) / 10.0
}

// FiveStarRate returns the exact miHoYo (Genshin/HSR) 5-star probability for a 1-indexed pull count.
func FiveStarRate(nextPity5 int) float64 {
	if nextPity5 >= HardPity5 {
		return 1.0
	}
	if nextPity5 >= SoftPity5Start {
		r := BaseFiveStarRate + float64(nextPity5-SoftPity5Start+1)*SoftPity5Slope
		if r > 1.0 {
			return 1.0
		}
		return r
	}
	return BaseFiveStarRate
}

// FourStarRate returns the exact miHoYo 4-star probability for a 1-indexed 4-star pity count.
func FourStarRate(nextPity4 int, rate5 float64) float64 {
	rem := 1.0 - rate5
	if rem <= 0 {
		return 0
	}
	if nextPity4 >= HardPity4 {
		return rem
	}
	if nextPity4 == SoftPity4Pull {
		if SoftPity4Rate > rem {
			return rem
		}
		return SoftPity4Rate
	}
	if BaseFourStarRate > rem {
		return rem
	}
	return BaseFourStarRate
}

// BuildPools splits rated profiles into 5★ (>= 80) and 4★ (< 80) pools and selects weekly Featured picks.
// Profiles must already be sorted by overallScore DESC, ratingCount DESC, displayName ASC.
func BuildPools(rated []ProfileCandidate, now time.Time) PoolSet {
	var fives, fours []ProfileCandidate
	for _, p := range rated {
		if p.OverallScore >= FiveStarThreshold {
			fives = append(fives, p)
		} else {
			fours = append(fours, p)
		}
	}

	ps := PoolSet{}
	isoYear, isoWeek := now.UTC().ISOWeek()
	weekIdx := isoYear*53 + isoWeek
	ps.RotationWeekLabel = now.UTC().Format("2006") + " · Week " + itoa(isoWeek)

	// Graceful fallback if no profile has reached 80.0 yet
	if len(fives) == 0 && len(rated) > 0 {
		limit := min(3, len(rated))
		fives = append(fives, rated[:limit]...)
		ps.Fallback5Star = true
	}
	// Graceful fallback if every rated profile is >= 80.0
	if len(fours) == 0 && len(rated) > 0 {
		fours = append(fours, rated...)
		ps.Fallback4Star = true
	}

	ps.FiveStars = fives
	ps.FourStars = fours

	if len(fives) > 0 {
		featIdx := weekIdx % len(fives)
		feat := fives[featIdx]
		ps.Featured5 = &feat
		for i, p := range fives {
			if i != featIdx {
				ps.Standard5 = append(ps.Standard5, p)
			}
		}
		if len(ps.Standard5) == 0 {
			ps.Standard5 = []ProfileCandidate{feat}
		}
	}

	if len(fours) > 0 {
		featCount := min(3, len(fours))
		start := weekIdx % len(fours)
		featMap := make(map[string]bool, featCount)
		for i := 0; i < featCount; i++ {
			p := fours[(start+i)%len(fours)]
			ps.Featured4 = append(ps.Featured4, p)
			featMap[p.ID] = true
		}
		for _, p := range fours {
			if !featMap[p.ID] {
				ps.Standard4 = append(ps.Standard4, p)
			}
		}
		if len(ps.Standard4) == 0 {
			ps.Standard4 = append([]ProfileCandidate(nil), ps.Featured4...)
		}
	}

	return ps
}

// RollOnce executes a single miHoYo roll and mutates PityState in place.
func RollOnce(state *PityState, pools PoolSet, rng RNG) RollOutcome {
	state.Pity5++
	state.Pity4++
	state.TotalPulls++

	p5AtPull := state.Pity5
	p4AtPull := state.Pity4

	rate5 := FiveStarRate(state.Pity5)
	rate4 := FourStarRate(state.Pity4, rate5)
	roll := rng.Float64()

	// 5★ Hit (if 5★ pool exists)
	if roll < rate5 && len(pools.FiveStars) > 0 {
		state.Pity5 = 0
		state.Total5Stars++

		var picked ProfileCandidate
		isFeatured := false
		wasGuaranteed := false

		if state.Banner == BannerFeatured && pools.Featured5 != nil {
			if state.Guaranteed5 {
				picked = *pools.Featured5
				isFeatured = true
				wasGuaranteed = true
				state.Guaranteed5 = false
			} else if rng.Float64() < 0.5 || len(pools.Standard5) == 0 {
				picked = *pools.Featured5
				isFeatured = true
				state.Guaranteed5 = false
			} else {
				picked = pools.Standard5[rng.Intn(len(pools.Standard5))]
				isFeatured = picked.ID == pools.Featured5.ID
				state.Guaranteed5 = !isFeatured
			}
		} else {
			picked = pools.FiveStars[rng.Intn(len(pools.FiveStars))]
		}

		// ~35% chance of dramatic 4★-purple-cracking-into-5★-gold fake-out reveal
		fakeOut := rng.Float64() < 0.35

		return RollOutcome{
			Rarity:        5,
			ItemKind:      "profile",
			Profile:       &picked,
			IsFeatured:    isFeatured,
			WasGuaranteed: wasGuaranteed,
			FakeOut:       fakeOut,
			Pity5AtPull:   p5AtPull,
			Pity4AtPull:   p4AtPull,
		}
	}

	// 4★ Hit (if 4★ pool exists)
	if roll < rate5+rate4 && len(pools.FourStars) > 0 {
		state.Pity4 = 0
		state.Total4Stars++

		var picked ProfileCandidate
		isFeatured := false
		wasGuaranteed := false

		if state.Banner == BannerFeatured && len(pools.Featured4) > 0 {
			if state.Guaranteed4 {
				picked = pools.Featured4[rng.Intn(len(pools.Featured4))]
				isFeatured = true
				wasGuaranteed = true
				state.Guaranteed4 = false
			} else if rng.Float64() < 0.5 || len(pools.Standard4) == 0 {
				picked = pools.Featured4[rng.Intn(len(pools.Featured4))]
				isFeatured = true
				state.Guaranteed4 = false
			} else {
				picked = pools.Standard4[rng.Intn(len(pools.Standard4))]
				isFeatured = false
				state.Guaranteed4 = true
			}
		} else {
			picked = pools.FourStars[rng.Intn(len(pools.FourStars))]
		}

		return RollOutcome{
			Rarity:        4,
			ItemKind:      "profile",
			Profile:       &picked,
			IsFeatured:    isFeatured,
			WasGuaranteed: wasGuaranteed,
			Pity5AtPull:   p5AtPull,
			Pity4AtPull:   p4AtPull,
		}
	}

	// 3★ Keepsake Hit
	ks := Keepsakes[rng.Intn(len(Keepsakes))]
	return RollOutcome{
		Rarity:      3,
		ItemKind:    "keepsake",
		Keepsake:    &ks,
		Pity5AtPull: p5AtPull,
		Pity4AtPull: p4AtPull,
	}
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	var buf [16]byte
	i := len(buf)
	for n > 0 {
		i--
		buf[i] = byte('0' + n%10)
		n /= 10
	}
	return string(buf[i:])
}
