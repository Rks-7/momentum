package mailer

import (
	"fmt"
	"net/smtp"

	"momentum-backend/internal/config"
)

type Mailer struct {
	cfg config.Config
}

func New(cfg config.Config) *Mailer {
	return &Mailer{cfg: cfg}
}

// SendOTP emails a 6-digit verification code.
//
// Zero-cost note: Gmail lets you send via SMTP for free using an "App
// Password" (Google Account -> Security -> App passwords). Set:
//   SMTP_HOST=smtp.gmail.com  SMTP_PORT=587
//   SMTP_USER=you@gmail.com  SMTP_PASS=<16-char app password>
// Free-tier transactional email APIs (e.g. Resend, Brevo) also work —
// just point these same env vars at their SMTP endpoint.
func (m *Mailer) SendOTP(toEmail, code string) error {
	if m.cfg.SMTPHost == "" {
		// No SMTP configured (e.g. local dev) — log instead of failing hard.
		fmt.Printf("[mailer] SMTP not configured — OTP for %s is: %s\n", toEmail, code)
		return nil
	}

	subject := "Your Momentum verification code"
	body := fmt.Sprintf(
		"Subject: %s\r\n"+
			"Content-Type: text/plain; charset=UTF-8\r\n"+
			"\r\n"+
			"Your verification code is: %s\r\n\r\nThis code expires in 10 minutes.\r\n",
		subject, code,
	)

	addr := fmt.Sprintf("%s:%d", m.cfg.SMTPHost, m.cfg.SMTPPort)
	auth := smtp.PlainAuth("", m.cfg.SMTPUser, m.cfg.SMTPPass, m.cfg.SMTPHost)

	err := smtp.SendMail(addr, auth, m.cfg.SMTPUser, []string{toEmail}, []byte(body))
	if err != nil {
		fmt.Printf("[mailer] SMTP sending failed for %s: %v\n", toEmail, err)
	}
	return err
}
