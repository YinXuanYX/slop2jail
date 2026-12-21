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
	if pools.Fallback5Star || len(pools.FiveStars) != 2 || len(pools.FourStars) != 2 {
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
	rng := &fixedRNG{floats: []float64{0.001, 0.9, 0.9, 0.001, 0.9}}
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
