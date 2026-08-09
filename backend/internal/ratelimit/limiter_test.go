package ratelimit

import (
	"testing"
	"time"
)

func TestLimiterAllowsUpToLimit(t *testing.T) {
	l := New(3, time.Minute)
	for i := 0; i < 3; i++ {
		if !l.Allow("client-a") {
			t.Fatalf("request %d should have been allowed within the limit", i+1)
		}
	}
}

func TestLimiterBlocksOverLimit(t *testing.T) {
	l := New(3, time.Minute)
	for i := 0; i < 3; i++ {
		l.Allow("client-b")
	}
	if l.Allow("client-b") {
		t.Error("the 4th request within the window should have been blocked")
	}
}

func TestLimiterKeysAreIndependent(t *testing.T) {
	l := New(1, time.Minute)
	if !l.Allow("client-c") {
		t.Fatal("first request for client-c should be allowed")
	}
	if !l.Allow("client-d") {
		t.Error("a different key (client-d) should have its own independent budget")
	}
	if l.Allow("client-c") {
		t.Error("client-c should already be over its limit")
	}
}

func TestLimiterResetsAfterWindowElapses(t *testing.T) {
	l := New(1, 30*time.Millisecond)
	if !l.Allow("client-e") {
		t.Fatal("first request should be allowed")
	}
	if l.Allow("client-e") {
		t.Fatal("second request within the window should be blocked")
	}
	time.Sleep(40 * time.Millisecond)
	if !l.Allow("client-e") {
		t.Error("request after the window elapsed should be allowed again")
	}
}
