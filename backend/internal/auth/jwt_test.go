package auth

import (
	"testing"
	"time"
)

const testSecret = "test-secret-do-not-use-in-prod"

func TestIssueAndParseAccessToken(t *testing.T) {
	token, err := IssueAccessToken(testSecret, "user-123", 15)
	if err != nil {
		t.Fatalf("IssueAccessToken returned error: %v", err)
	}

	claims, err := ParseToken(testSecret, token)
	if err != nil {
		t.Fatalf("ParseToken returned error on a freshly issued token: %v", err)
	}
	if claims.UserID != "user-123" {
		t.Errorf("expected UserID 'user-123', got %q", claims.UserID)
	}
	if claims.Subject == "pending_password" {
		t.Error("a normal access token must not carry the pending_password subject")
	}
}

func TestPendingTokenIsScopedSeparately(t *testing.T) {
	token, err := IssuePendingToken(testSecret, "user-456")
	if err != nil {
		t.Fatalf("IssuePendingToken returned error: %v", err)
	}
	claims, err := ParseToken(testSecret, token)
	if err != nil {
		t.Fatalf("ParseToken returned error: %v", err)
	}
	if claims.Subject != "pending_password" {
		t.Errorf("expected Subject 'pending_password', got %q", claims.Subject)
	}
	if claims.UserID != "user-456" {
		t.Errorf("expected UserID 'user-456', got %q", claims.UserID)
	}
}

func TestParseTokenRejectsWrongSecret(t *testing.T) {
	token, err := IssueAccessToken(testSecret, "user-789", 15)
	if err != nil {
		t.Fatalf("IssueAccessToken returned error: %v", err)
	}
	if _, err := ParseToken("a-completely-different-secret", token); err == nil {
		t.Error("expected ParseToken to reject a token signed with a different secret")
	}
}

func TestParseTokenRejectsExpiredToken(t *testing.T) {
	// Issue a token that expired 1 minute ago by asking for a negative TTL.
	token, err := IssueAccessToken(testSecret, "user-expired", -1)
	if err != nil {
		t.Fatalf("IssueAccessToken returned error: %v", err)
	}
	time.Sleep(10 * time.Millisecond) // make sure "now" has moved past expiry
	if _, err := ParseToken(testSecret, token); err == nil {
		t.Error("expected ParseToken to reject an expired token")
	}
}

func TestParseTokenRejectsGarbage(t *testing.T) {
	if _, err := ParseToken(testSecret, "not-a-real-jwt"); err == nil {
		t.Error("expected ParseToken to reject a malformed token string")
	}
}
