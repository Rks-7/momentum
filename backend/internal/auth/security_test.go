package auth

import (
	"regexp"
	"testing"
)

func TestHashPasswordAndCheck(t *testing.T) {
	hash, err := HashPassword("correct-horse-battery-staple")
	if err != nil {
		t.Fatalf("HashPassword returned error: %v", err)
	}
	if hash == "correct-horse-battery-staple" {
		t.Fatal("hash must not equal the plaintext password")
	}
	if !CheckPassword(hash, "correct-horse-battery-staple") {
		t.Error("CheckPassword should accept the correct password")
	}
	if CheckPassword(hash, "wrong-password") {
		t.Error("CheckPassword should reject an incorrect password")
	}
}

func TestGenerateOTPFormat(t *testing.T) {
	sixDigits := regexp.MustCompile(`^\d{6}$`)
	seen := map[string]bool{}
	for i := 0; i < 50; i++ {
		code, err := GenerateOTP()
		if err != nil {
			t.Fatalf("GenerateOTP returned error: %v", err)
		}
		if !sixDigits.MatchString(code) {
			t.Fatalf("expected a 6-digit code, got %q", code)
		}
		seen[code] = true
	}
	// Not a strict requirement, but 50 draws from 10^6 possibilities
	// should virtually never collide down to 1 unique value.
	if len(seen) < 2 {
		t.Error("GenerateOTP appears to not be randomising codes")
	}
}

func TestHashOTPAndCheck(t *testing.T) {
	hash := HashOTP("042917")
	if hash == "042917" {
		t.Fatal("OTP hash must not equal the plaintext code")
	}
	if !CheckOTP(hash, "042917") {
		t.Error("CheckOTP should accept the correct code")
	}
	if CheckOTP(hash, "000000") {
		t.Error("CheckOTP should reject an incorrect code")
	}
}

func TestGenerateOpaqueTokenIsUnique(t *testing.T) {
	a, err := GenerateOpaqueToken()
	if err != nil {
		t.Fatalf("GenerateOpaqueToken returned error: %v", err)
	}
	b, err := GenerateOpaqueToken()
	if err != nil {
		t.Fatalf("GenerateOpaqueToken returned error: %v", err)
	}
	if a == b {
		t.Error("two calls to GenerateOpaqueToken produced the same token")
	}
	if len(a) != 64 { // 32 bytes, hex-encoded
		t.Errorf("expected a 64-character hex token, got length %d", len(a))
	}
}
