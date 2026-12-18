package auth

import (
	"sync"
	"time"
)

// RateLimiter provides lightweight in-memory sliding-window throttling suitable for Raspberry Pi.
type RateLimiter struct {
	mu      sync.Mutex
	window  time.Duration
	maxHits int
	hits    map[string][]time.Time
}

func NewRateLimiter(maxHits int, window time.Duration) *RateLimiter {
	return &RateLimiter{
		window:  window,
		maxHits: maxHits,
		hits:    make(map[string][]time.Time),
	}
}

func (rl *RateLimiter) Allow(key string) bool {
	rl.mu.Lock()
	defer rl.mu.Unlock()

	now := time.Now()
	cutoff := now.Add(-rl.window)
	prev := rl.hits[key]
	kept := prev[:0]
	for _, ts := range prev {
		if ts.After(cutoff) {
			kept = append(kept, ts)
		}
	}
	if len(kept) >= rl.maxHits {
		rl.hits[key] = kept
		return false
	}
	kept = append(kept, now)
	rl.hits[key] = kept

	// Opportunistic cleanup to keep memory tiny
	if len(rl.hits) > 512 {
		for k, list := range rl.hits {
			if len(list) == 0 || list[len(list)-1].Before(cutoff) {
				delete(rl.hits, k)
			}
		}
	}
	return true
}
