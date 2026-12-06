package config

import (
	"os"
	"strconv"
	"strings"
)

// Config holds every environment-driven setting the server needs.
// Zero-cost deployment note: all of these can be set as free-tier env
// vars on Render / Koyeb / Fly.io — no paid config store required.
type Config struct {
	Port                string
	DatabaseURL         string
	DatabaseURLUnpooled string
	DBDebug             bool
	JWTSecret         string
	JWTAccessTTLMins  int
	JWTRefreshTTLDays int
	FrontendURL       string   // raw value (single or comma-separated)
	AllowedOrigins    []string // parsed CORS allow-list

	// Email / OTP delivery (supports Resend HTTPS API, Brevo HTTPS API, or SMTP).
	ResendAPIKey string
	BrevoAPIKey  string
	EmailFrom    string

	SMTPHost string
	SMTPPort int
	SMTPUser string
	SMTPPass string
	SMTPFrom string // fallback alias for EmailFrom
}

func Load() Config {
	frontendURL := getEnv("FRONTEND_URL", "http://localhost:5173")
	smtpFrom := getEnv("SMTP_FROM", "Momentum <no-reply@example.com>")
	emailFrom := getEnv("EMAIL_FROM", smtpFrom)
	databaseURL := getEnv("DATABASE_URL", "")

	return Config{
		Port:                getEnv("PORT", "8080"),
		DatabaseURL:         databaseURL,
		DatabaseURLUnpooled: getEnv("DATABASE_URL_UNPOOLED", databaseURL),
		DBDebug:             getEnvBool("DB_DEBUG", false),
		JWTSecret:         getEnv("JWT_SECRET", "dev-only-change-me"),
		JWTAccessTTLMins:  getEnvInt("JWT_ACCESS_TTL_MINUTES", 15),
		JWTRefreshTTLDays: getEnvInt("JWT_REFRESH_TTL_DAYS", 30),
		FrontendURL:       frontendURL,
		AllowedOrigins:    parseOrigins(frontendURL),

		ResendAPIKey: getEnv("RESEND_API_KEY", ""),
		BrevoAPIKey:  getEnv("BREVO_API_KEY", ""),
		EmailFrom:    emailFrom,

		SMTPHost: getEnv("SMTP_HOST", ""),
		SMTPPort: getEnvInt("SMTP_PORT", 587),
		SMTPUser: getEnv("SMTP_USER", ""),
		SMTPPass: getEnv("SMTP_PASS", ""),
		SMTPFrom: smtpFrom,
	}
}

func parseOrigins(raw string) []string {
	var origins []string
	for _, part := range strings.Split(raw, ",") {
		trimmed := strings.TrimRight(strings.TrimSpace(part), "/")
		if trimmed != "" {
			origins = append(origins, trimmed)
		}
	}
	if len(origins) == 0 {
		return []string{"http://localhost:5173"}
	}
	return origins
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func getEnvInt(key string, fallback int) int {
	if v := os.Getenv(key); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return fallback
}

func getEnvBool(key string, fallback bool) bool {
	if v := os.Getenv(key); v != "" {
		if b, err := strconv.ParseBool(v); err == nil {
			return b
		}
	}
	return fallback
}
