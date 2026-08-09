package ratelimit

import (
	"sync"
	"time"
)

// bucket is a simple fixed-window counter: N requests allowed per window,
// reset when the window elapses. Good enough to blunt brute-force attempts
// without any external dependency (Redis, etc.) — appropriate for a
// low-traffic, zero-cost deployment.
type bucket struct {
	count      int
	windowEnds time.Time
}

type Limiter struct {
	mu      sync.Mutex
	buckets map[string]*bucket
	limit   int
	window  time.Duration
}

// New creates a limiter allowing `limit` requests per `window`, keyed by
// whatever string the caller passes to Allow (typically client IP, or
// IP+route, or IP+email for tighter per-account limits).
func New(limit int, window time.Duration) *Limiter {
	l := &Limiter{
		buckets: make(map[string]*bucket),
		limit:   limit,
		window:  window,
	}
	go l.janitor()
	return l
}

func (l *Limiter) Allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := time.Now()
	b, ok := l.buckets[key]
	if !ok || now.After(b.windowEnds) {
		l.buckets[key] = &bucket{count: 1, windowEnds: now.Add(l.window)}
		return true
	}
	if b.count >= l.limit {
		return false
	}
	b.count++
	return true
}

// janitor periodically clears expired buckets so this map doesn't grow
// unbounded on a long-running process.
func (l *Limiter) janitor() {
	ticker := time.NewTicker(5 * time.Minute)
	for range ticker.C {
		l.mu.Lock()
		now := time.Now()
		for k, b := range l.buckets {
			if now.After(b.windowEnds) {
				delete(l.buckets, k)
			}
		}
		l.mu.Unlock()
	}
}
