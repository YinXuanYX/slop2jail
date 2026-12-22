package gacha

import (
	"math"
	"testing"
	"time"
)

type fixedRNG struct {
	floats []float64
	ints   []int
	fi, ii int
}

func (f *fixedRNG) Float64() float64 {
	if len(f.floats) == 0 {
		return 0.99
	}
	v := f.floats[f.fi%len(f.floats)]
	f.fi++
	return v
}

func (f *fixedRNG) Intn(n int) int {
	if n <= 1 || len(f.ints) == 0 {
		return 0
	}
	v := f.ints[f.ii%len(f.ints)] % n
	f.ii++
	return v
}

func TestMiHoYoProbabilityCurve(t *testing.T) {
	if math.Abs(FiveStarRate(1)-0.006) > 1e-9 {
		t.Fatalf("expected base 5* rate 0.006, got %v", FiveStarRate(1))
	}
	if math.Abs(FiveStarRate(73)-0.006) > 1e-9 {
		t.Fatalf("expected pull 73 5* rate 0.006, got %v", FiveStarRate(73))
	}
	if math.Abs(FiveStarRate(74)-0.066) > 1e-9 {
		t.Fatalf("expected soft pity pull 74 = 0.066, got %v", FiveStarRate(74))
	}
	if FiveStarRate(90) != 1.0 {
		t.Fatalf("expected hard pity pull 90 = 1.0, got %v", FiveStarRate(90))
	}
	if math.Abs(FourStarRate(1, 0.006)-0.051) > 1e-9 {
		t.Fatalf("expected base 4* rate 0.051, got %v", FourStarRate(1, 0.006))
	}
	if math.Abs(FourStarRate(10, 0.006)-(1.0-0.006)) > 1e-9 {
		t.Fatalf("expected hard 4* pity at 10, got %v", FourStarRate(10, 0.006))
	}
}

func TestHardPity90AndTenPullFourStarGuarantee(t *testing.T) {
	rated := []ProfileCandidate{
		{ID: "p5a", DisplayName: "Gold A", OverallScore: 88.4},
		{ID: "p5b", DisplayName: "Gold B", OverallScore: 82.0},
		{ID: "p4a", DisplayName: "Purple A", OverallScore: 74.2},
		{ID: "p4b", DisplayName: "Purple B", OverallScore: 63.5},
	}
	pools := BuildPools(rated, time.Date(2026, 12, 21, 0, 0, 0, 0, time.UTC))
	if pools.Fallback5Star || len(pools.FiveStars) != 2 || len(pools.FourStars) != 1 || len(pools.ThreeStars) != 1 {
		t.Fatalf("unexpected pool split: %+v", pools)
	}

	// Worst-case RNG (0.9999 on every roll) must still trigger 4* on pull 10 and 5* on pull 90
	state := &PityState{Banner: BannerFeatured}
	rng := &fixedRNG{floats: []float64{0.9999}}
	got4At10 := false
	got5At90 := false
	for i := 1; i <= 90; i++ {
		out := RollOnce(state, pools, rng)
		if i == 10 && out.Rarity >= 4 {
			got4At10 = true
		}
		if i == 90 {
			if out.Rarity != 5 {
				t.Fatalf("expected guaranteed 5* at pull 90, got %d*", out.Rarity)
			}
			got5At90 = true
		}
	}
	if !got4At10 || !got5At90 {
		t.Fatalf("pity guarantees failed: got4At10=%v got5At90=%v", got4At10, got5At90)
	}
	if state.Pity5 != 0 {
		t.Fatalf("expected pity5 reset to 0 after 5* hit, got %d", state.Pity5)
	}
}

func TestFiftyFiftyLossTriggersGuarantee(t *testing.T) {
	rated := []ProfileCandidate{
		{ID: "p5a", DisplayName: "Gold A", OverallScore: 91.0},
		{ID: "p5b", DisplayName: "Gold B", OverallScore: 84.0},
		{ID: "p4a", DisplayName: "Purple A", OverallScore: 71.0},
	}
	pools := BuildPools(rated, time.Date(2026, 12, 21, 0, 0, 0, 0, time.UTC))
	state := &PityState{Banner: BannerFeatured}

	// Pull 1: hit 5* (0.001 < 0.006), lose 50/50 (0.9 >= 0.5), fakeOut (0.9)
	rng := &fixedRNG{floats: []float64{0.001, 0.9, 0.001}}
	out1 := RollOnce(state, pools, rng)
	if out1.Rarity != 5 || out1.IsFeatured || !state.Guaranteed5 {
		t.Fatalf("expected 50/50 loss setting Guaranteed5=true, got out=%+v state=%+v", out1, state)
	}

	// Pull 2: hit 5* (0.001) -> MUST be Featured and WasGuaranteed=true, clearing Guaranteed5
	out2 := RollOnce(state, pools, rng)
	if out2.Rarity != 5 || !out2.IsFeatured || !out2.WasGuaranteed || state.Guaranteed5 {
		t.Fatalf("expected guaranteed featured 5*, got out=%+v state=%+v", out2, state)
	}
	if out2.Profile.ID != pools.Featured5.ID {
		t.Fatalf("expected featured profile %s, got %s", pools.Featured5.ID, out2.Profile.ID)
	}
}

func TestFiveRarityDistributionAndKeepsakeFallback(t *testing.T) {
	if got := RarityForScore(80.0); got != 5 {
		t.Fatalf("expected 5 for 80.0, got %d", got)
	}
	if got := RarityForScore(74.5); got != 4 {
		t.Fatalf("expected 4 for 74.5, got %d", got)
	}
	if got := RarityForScore(64.0); got != 3 {
		t.Fatalf("expected 3 for 64.0, got %d", got)
	}
	if got := RarityForScore(52.0); got != 2 {
		t.Fatalf("expected 2 for 52.0, got %d", got)
	}
	if got := RarityForScore(38.0); got != 1 {
		t.Fatalf("expected 1 for 38.0, got %d", got)
	}

	// Only 5★, 4★, and 3★ profiles exist; 2★ and 1★ should fall back cleanly to Keepsakes
	rated := []ProfileCandidate{
		{ID: "p5", DisplayName: "Legend", OverallScore: 86.0},
		{ID: "p4", DisplayName: "Epic", OverallScore: 74.0},
		{ID: "p3", DisplayName: "Rare", OverallScore: 63.0},
	}
	pools := BuildPools(rated, time.Date(2026, 12, 21, 0, 0, 0, 0, time.UTC))
	if pools.Fallback5Star || pools.Fallback4Star || pools.Fallback3Star {
		t.Fatalf("unexpected fallback on populated 5/4/3 tiers: %+v", pools)
	}
	if !pools.Fallback2Star || !pools.Fallback1Star {
		t.Fatalf("expected fallback on empty 2/1 tiers")
	}

	st := PityState{Banner: BannerFeatured}
	rng := NewCryptoRNG()
	counts := map[int]int{}
	for i := 0; i < 400; i++ {
		out := RollOnce(&st, pools, rng)
		counts[out.Rarity]++
		if out.Rarity == 3 && out.ItemKind != "profile" {
			t.Fatalf("expected 3★ profile when 3★ pool is populated")
		}
		if (out.Rarity == 2 || out.Rarity == 1) && out.ItemKind != "keepsake" {
			t.Fatalf("expected keepsake fallback for empty %d★ tier", out.Rarity)
		}
	}
	for r := 1; r <= 5; r++ {
		if counts[r] == 0 {
			t.Fatalf("expected at least one %d★ hit across 400 pulls, got counts=%v", r, counts)
		}
	}
}
