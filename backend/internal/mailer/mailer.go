package mailer

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/mail"
	"net/smtp"
	"time"

	"momentum-backend/internal/config"
)

type Mailer struct {
	cfg        config.Config
	httpClient *http.Client
}

func New(cfg config.Config) *Mailer {
	return &Mailer{
		cfg:        cfg,
		httpClient: &http.Client{Timeout: 10 * time.Second},
	}
}

// SendOTP emails a 6-digit verification code using the first configured
// provider:
//  1. Resend HTTPS API (RESEND_API_KEY) — works on free tiers that block SMTP.
//  2. Brevo HTTPS API (BREVO_API_KEY) — 300/day free, works with a verified Gmail.
//  3. SMTP (SMTP_HOST/PORT/USER/PASS) — e.g. Gmail App Password.
//  4. Console log fallback — prints the OTP to stdout for local development.
func (m *Mailer) SendOTP(toEmail, code string) error {
	subject := "Your Momentum verification code"
	textBody := fmt.Sprintf("Your verification code is: %s\n\nThis code expires in 10 minutes.\n", code)

	switch {
	case m.cfg.ResendAPIKey != "":
		return m.sendViaResend(toEmail, subject, textBody)
	case m.cfg.BrevoAPIKey != "":
		return m.sendViaBrevo(toEmail, subject, textBody)
	case m.cfg.SMTPHost != "":
		return m.sendViaSMTP(toEmail, subject, textBody)
	default:
		fmt.Printf("[mailer] DEV MODE (no email provider configured) — OTP for %s is: %s\n", toEmail, code)
		return nil
	}
}

func (m *Mailer) sendViaResend(toEmail, subject, textBody string) error {
	payload := map[string]any{
		"from":    m.cfg.EmailFrom,
		"to":      []string{toEmail},
		"subject": subject,
		"text":    textBody,
	}
	return m.postJSON(
		"https://api.resend.com/emails",
		map[string]string{"Authorization": "Bearer " + m.cfg.ResendAPIKey},
		payload,
		"resend",
	)
}

func (m *Mailer) sendViaBrevo(toEmail, subject, textBody string) error {
	senderName, senderEmail := parseSender(m.cfg.EmailFrom)
	payload := map[string]any{
		"sender":      map[string]string{"name": senderName, "email": senderEmail},
		"to":          []map[string]string{{"email": toEmail}},
		"subject":     subject,
		"textContent": textBody,
	}
	return m.postJSON(
		"https://api.brevo.com/v3/smtp/email",
		map[string]string{"api-key": m.cfg.BrevoAPIKey},
		payload,
		"brevo",
	)
}

func (m *Mailer) sendViaSMTP(toEmail, subject, textBody string) error {
	msg := fmt.Sprintf(
		"From: %s\r\n"+
			"To: %s\r\n"+
			"Subject: %s\r\n"+
			"Content-Type: text/plain; charset=UTF-8\r\n"+
			"\r\n"+
			"%s",
		m.cfg.EmailFrom, toEmail, subject, textBody,
	)

	addr := fmt.Sprintf("%s:%d", m.cfg.SMTPHost, m.cfg.SMTPPort)
	auth := smtp.PlainAuth("", m.cfg.SMTPUser, m.cfg.SMTPPass, m.cfg.SMTPHost)

	err := smtp.SendMail(addr, auth, m.cfg.SMTPUser, []string{toEmail}, []byte(msg))
	if err != nil {
		fmt.Printf("[mailer] SMTP sending failed for %s: %v\n", toEmail, err)
	}
	return err
}

func (m *Mailer) postJSON(url string, headers map[string]string, payload any, provider string) error {
	raw, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("%s marshal: %w", provider, err)
	}
	req, err := http.NewRequest(http.MethodPost, url, bytes.NewReader(raw))
	if err != nil {
		return fmt.Errorf("%s request: %w", provider, err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	for k, v := range headers {
		req.Header.Set(k, v)
	}

	resp, err := m.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("%s send: %w", provider, err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 1024))
		return fmt.Errorf("%s API error (%d): %s", provider, resp.StatusCode, string(body))
	}
	return nil
}

func parseSender(raw string) (string, string) {
	if addr, err := mail.ParseAddress(raw); err == nil && addr.Address != "" {
		name := addr.Name
		if name == "" {
			name = "Momentum"
		}
		return name, addr.Address
	}
	return "Momentum", raw
}
