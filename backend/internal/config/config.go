package config

import (
	"os"
	"strconv"
)

// Config holds every environment-driven setting the server needs.
// Zero-cost deployment note: all of these can be set as free-tier env
// vars on Fly.io / Render / Railway — no paid config store required.
type Config struct {
	Port              string
	DatabaseURL       string // Supabase connection string
	JWTSecret         string
	JWTAccessTTLMins  int
	JWTRefreshTTLDays int
	FrontendURL       string // used for CORS allow-list

	SMTPHost string
	SMTPPort int
	SMTPUser string
	SMTPPass string
	SMTPFrom string // e.g. "Momentum <no-reply@yourdomain.com>"
}

func Load() Config {
	return Config{
		Port:              getEnv("PORT", "8080"),
		DatabaseURL:       getEnv("DATABASE_URL", ""),
		JWTSecret:         getEnv("JWT_SECRET", "dev-only-change-me"),
		JWTAccessTTLMins:  getEnvInt("JWT_ACCESS_TTL_MINUTES", 15),
		JWTRefreshTTLDays: getEnvInt("JWT_REFRESH_TTL_DAYS", 30),
		FrontendURL:       getEnv("FRONTEND_URL", "http://localhost:5173"),

		SMTPHost: getEnv("SMTP_HOST", ""),
		SMTPPort: getEnvInt("SMTP_PORT", 587),
		SMTPUser: getEnv("SMTP_USER", ""),
		SMTPPass: getEnv("SMTP_PASS", ""),
		SMTPFrom: getEnv("SMTP_FROM", "Momentum <no-reply@example.com>"),
	}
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
