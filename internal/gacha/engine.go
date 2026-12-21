package gacha

import (
	"crypto/rand"
	"encoding/binary"
	"math"
	mathrand "math/rand"
	"time"
)

const (
	// Fixed overall-score cutoffs for the 5-rarity gacha system (Gacha-scoped only).
	FiveStarThreshold  = 80.0
	FourStarThreshold  = 70.0
	ThreeStarThreshold = 60.0
	TwoStarThreshold   = 45.0

	// Exact miHoYo pity curve for 5★ & 4★, with remaining 94.3% split across 3★ / 2★ / 1★.
	BaseFiveStarRate  = 0.006
	SoftPity5Start    = 74
	SoftPity5Slope    = 0.06
	HardPity5         = 90
	BaseFourStarRate  = 0.051
	SoftPity4Pull     = 9
	SoftPity4Rate     = 0.561
	HardPity4         = 10
	BaseThreeStarRate = 0.180
	BaseTwoStarRate   = 0.343
	BaseOneStarRate   = 0.420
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
	{Key: "left_on_read", Name: "Left-On-Read Relic", Subtitle: "Seen at 11:42 PM. Reply still pending.", Seed: "ks-read"},
	{Key: "coffee_ticket", Name: "Iced Latte Ticket", Subtitle: "Redeemable whenever morale drops below 40%.", Seed: "ks-latte"},
	{Key: "inside_joke", Name: "Unexplainable Lore", Subtitle: "Impossible to translate to outsiders without a whiteboard.", Seed: "ks-lore"},
	{Key: "group_polaroid", Name: "Blurry Polaroid", Subtitle: "Nobody is looking at the camera, yet it is iconic.", Seed: "ks-polaroid"},
	{Key: "battery_12", Name: "12% Battery Lifeline", Subtitle: "Somehow lasts three more hours in Low Power Mode.", Seed: "ks-battery"},
	{Key: "playlist_3am", Name: "3AM Playlist Link", Subtitle: "Sent without context. Hits harder after midnight.", Seed: "ks-playlist"},
	{Key: "parking_luck", Name: "Front-Row Parking Charm", Subtitle: "Manifests an open spot right outside the venue.", Seed: "ks-parking"},
	{Key: "fries_tax", Name: "Taxed Fries", Subtitle: "Declared 'I am not hungry' five minutes prior.", Seed: "ks-fries"},
	{Key: "on_my_way", Name: "'5 Mins Away' Text", Subtitle: "Translated accurately: has not put shoes on yet.", Seed: "ks-omw"},
	{Key: "shotgun_claim", Name: "Front-Seat Shotgun", Subtitle: "Valid only when called while the car is in sight.", Seed: "ks-shotgun"},
}

type PityState struct {
	Banner       BannerKey `json:"banner"`
	Pity5        int       `json:"pity5"`
	Pity4        int       `json:"pity4"`
	Guaranteed5  bool      `json:"guaranteed5"`
	Guaranteed4  bool      `json:"guaranteed4"`
	TotalPulls   int       `json:"totalPulls"`
	Total5Stars  int       `json:"total5Stars"`
	Total4Stars  int       `json:"total4Stars"`
	SoftPity5At  int       `json:"softPity5At"`
	HardPity5At  int       `json:"hardPity5At"`
	HardPity4At  int       `json:"hardPity4At"`
	CurrentRate5 float64   `json:"currentRate5"`
}

type PoolSet struct {
	FiveStars         []ProfileCandidate
	FourStars         []ProfileCandidate
	ThreeStars        []ProfileCandidate
	TwoStars          []ProfileCandidate
	OneStars          []ProfileCandidate
	Featured5         *ProfileCandidate
	Standard5         []ProfileCandidate
	Featured4         []ProfileCandidate
	Standard4         []ProfileCandidate
	Fallback5Star     bool
	Fallback4Star     bool
	Fallback3Star     bool
	Fallback2Star     bool
	Fallback1Star     bool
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

type cryptoRNG struct {
	r *mathrand.Rand
}

func NewCryptoRNG() RNG {
	var b [8]byte
	_, _ = rand.Read(b[:])
	seed := int64(binary.LittleEndian.Uint64(b[:]))
	return &cryptoRNG{r: mathrand.New(mathrand.NewSource(seed))}
}

func (c *cryptoRNG) Float64() float64 { return c.r.Float64() }
func (c *cryptoRNG) Intn(n int) int {
	if n <= 1 {
		return 0
	}
	return c.r.Intn(n)
}

// ComputeOverall returns the gacha-scoped equal arithmetic mean of the 5 active attributes,
// rounded to 1 decimal place.
func ComputeOverall(looks, competence, realScore, humble, normality float64) float64 {
	avg := (looks + competence + realScore + humble + normality) / 5.0
	return math.Round(avg*10) / 10
}

// RarityForScore maps a profile's Overall Marks to its true 1★–5★ tier using fixed score cutoffs.
func RarityForScore(score float64) int {
	switch {
	case score >= FiveStarThreshold:
		return 5
	case score >= FourStarThreshold:
		return 4
	case score >= ThreeStarThreshold:
		return 3
	case score >= TwoStarThreshold:
		return 2
	default:
		return 1
	}
}

// FiveStarRate returns the exact miHoYo 5★ probability for a given 1-indexed pull number (pity5 + 1).
func FiveStarRate(nextPull int) float64 {
	if nextPull >= HardPity5 {
		return 1.0
	}
	if nextPull < SoftPity5Start {
		return BaseFiveStarRate
	}
	rate := BaseFiveStarRate + float64(nextPull-SoftPity5Start+1)*SoftPity5Slope
	if rate > 1.0 {
		return 1.0
	}
	return rate
}

// FourStarRate returns the exact miHoYo 4★ probability for a given 1-indexed pull number (pity4 + 1),
// capped so rate5 + rate4 never exceeds 1.0.
func FourStarRate(nextPull4 int, rate5 float64) float64 {
	var r4 float64
	switch {
	case nextPull4 >= HardPity4:
		r4 = 1.0
	case nextPull4 == SoftPity4Pull:
		r4 = SoftPity4Rate
	default:
		r4 = BaseFourStarRate
	}
	if rate5+r4 > 1.0 {
		r4 = math.Max(0, 1.0-rate5)
	}
	return r4
}

// BuildPools partitions rated candidates into 5 score-based rarities (80 / 70 / 60 / 45)
// and computes deterministic weekly rate-up rotation for the Featured banner.
func BuildPools(rated []ProfileCandidate, now time.Time) PoolSet {
	year, week := now.UTC().ISOWeek()
	weekIdx := year*53 + week

	var fives, fours, threes, twos, ones []ProfileCandidate
	for _, c := range rated {
		switch RarityForScore(c.OverallScore) {
		case 5:
			fives = append(fives, c)
		case 4:
			fours = append(fours, c)
		case 3:
			threes = append(threes, c)
		case 2:
			twos = append(twos, c)
		default:
			ones = append(ones, c)
		}
	}

	ps := PoolSet{
		RotationWeekLabel: now.UTC().Format("2006") + " · Week " + itoa(week),
	}

	// Graceful fallback if no profile has reached 80.0+ yet: feature top 3 rated profiles
	if len(fives) == 0 && len(rated) > 0 {
		limit := min(3, len(rated))
		fives = append(fives, rated[:limit]...)
		ps.Fallback5Star = true
	}

	// Graceful fallback if no profile sits in 70.0–79.9: promote 60+ or all rated into 4★ banner pool
	if len(fours) == 0 && len(rated) > 0 {
		if len(threes) > 0 {
			fours = append(fours, threes...)
		} else {
			fours = append(fours, rated...)
		}
		ps.Fallback4Star = true
	}

	// Empty lower tiers cleanly use FACET Keepsakes during rolls
	ps.Fallback3Star = len(threes) == 0
	ps.Fallback2Star = len(twos) == 0
	ps.Fallback1Star = len(ones) == 0

	ps.FiveStars = fives
	ps.FourStars = fours
	ps.ThreeStars = threes
	ps.TwoStars = twos
	ps.OneStars = ones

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

func rollLowerTier(rarity int, pool []ProfileCandidate, rng RNG, p5, p4 int) RollOutcome {
	if len(pool) > 0 {
		picked := pool[rng.Intn(len(pool))]
		return RollOutcome{
			Rarity:      rarity,
			ItemKind:    "profile",
			Profile:     &picked,
			Pity5AtPull: p5,
			Pity4AtPull: p4,
		}
	}
	ks := Keepsakes[rng.Intn(len(Keepsakes))]
	return RollOutcome{
		Rarity:      rarity,
		ItemKind:    "keepsake",
		Keepsake:    &ks,
		Pity5AtPull: p5,
		Pity4AtPull: p4,
	}
}

// RollOnce executes a single 5-rarity miHoYo roll and mutates PityState in place.
func RollOnce(state *PityState, pools PoolSet, rng RNG) RollOutcome {
	state.Pity5++
	state.Pity4++
	state.TotalPulls++

	p5AtPull := state.Pity5
	p4AtPull := state.Pity4

	rate5 := FiveStarRate(state.Pity5)
	rate4 := FourStarRate(state.Pity4, rate5)
	roll := rng.Float64()

	// 5★ Crown Gold Hit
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

		return RollOutcome{
			Rarity:        5,
			ItemKind:      "profile",
			Profile:       &picked,
			IsFeatured:    isFeatured,
			WasGuaranteed: wasGuaranteed,
			FakeOut:       false,
			Pity5AtPull:   p5AtPull,
			Pity4AtPull:   p4AtPull,
		}
	}

	// 4★ Prism Violet Hit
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

	// Remaining probability splits proportionally across 3★ Cobalt (18.0%), 2★ Emerald (34.3%), 1★ Slate (42.0%)
	rem := math.Max(1e-9, 1.0-(rate5+rate4))
	lowerSum := BaseThreeStarRate + BaseTwoStarRate + BaseOneStarRate
	rate3 := rem * (BaseThreeStarRate / lowerSum)
	rate2 := rem * (BaseTwoStarRate / lowerSum)

	if roll < rate5+rate4+rate3 {
		return rollLowerTier(3, pools.ThreeStars, rng, p5AtPull, p4AtPull)
	}
	if roll < rate5+rate4+rate3+rate2 {
		return rollLowerTier(2, pools.TwoStars, rng, p5AtPull, p4AtPull)
	}
	return rollLowerTier(1, pools.OneStars, rng, p5AtPull, p4AtPull)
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
