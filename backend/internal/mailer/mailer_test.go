package mailer

import (
	"testing"

	"momentum-backend/internal/config"
)

func TestParseSender(t *testing.T) {
	name, email := parseSender("Momentum <hello@example.com>")
	if name != "Momentum" || email != "hello@example.com" {
		t.Fatalf("unexpected parseSender result: name=%q email=%q", name, email)
	}

	name, email = parseSender("plain@example.com")
	if name != "Momentum" || email != "plain@example.com" {
		t.Fatalf("unexpected parseSender fallback: name=%q email=%q", name, email)
	}
}

func TestSendOTPConsoleFallback(t *testing.T) {
	m := New(config.Config{})
	if err := m.SendOTP("user@example.com", "654321"); err != nil {
		t.Fatalf("expected console fallback to succeed, got error: %v", err)
	}
}
