package main

import (
	"context"
	"log"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"

	"momentum-backend/internal/achievements"
	"momentum-backend/internal/auth"
	"momentum-backend/internal/config"
	"momentum-backend/internal/dashboard"
	"momentum-backend/internal/db"
	"momentum-backend/internal/fitness"
	"momentum-backend/internal/goals"
	"momentum-backend/internal/habits"
	"momentum-backend/internal/mailer"
	"momentum-backend/internal/middleware"
	"momentum-backend/internal/ratelimit"
	"momentum-backend/internal/report"
	"momentum-backend/internal/tasks"
	"momentum-backend/internal/user"
)

func main() {
	// Load local env files if present (no-op in production).
	// Root .env.local (managed by `neon deploy`) takes precedence over backend/.env.
	for _, envFile := range []string{".env.local", "../.env.local", ".env", "../.env"} {
		_ = godotenv.Load(envFile)
	}

	cfg := config.Load()

	// Use the direct/unpooled connection for schema migrations and the pooled
	// connection for application queries (per Neon Postgres best practices).
	if err := db.RunMigrations(cfg.DatabaseURLUnpooled); err != nil {
		log.Fatalf("migrations failed: %v", err)
	}

	ctx := context.Background()
	pool, err := db.ConnectWithOptions(ctx, cfg.DatabaseURL, cfg.DBDebug)
	if err != nil {
		log.Fatalf("database connection failed: %v", err)
	}
	defer pool.Close()
	log.Println("Database successfully connected!")

	m := mailer.New(cfg)
	authRepo := auth.NewRepo(pool)
	authHandler := auth.NewHandler(authRepo, m, cfg)
	userHandler := user.NewHandler(authRepo, pool)

	achievementsRepo := achievements.NewRepo(pool)
	achievementsHandler := achievements.NewHandlerFromRepo(achievementsRepo)

	habitsHandler := habits.NewHandler(pool, achievementsRepo)
	fitnessHandler := fitness.NewHandler(pool, achievementsRepo)
	bodyMetricsHandler := fitness.NewBodyMetricsHandler(pool)
	goalsHandler := goals.NewHandler(pool, achievementsRepo)
	tasksHandler := tasks.NewHandler(pool, achievementsRepo)
	dashboardHandler := dashboard.NewHandler(pool)

	r := gin.Default()

	r.Use(cors.New(cors.Config{
		AllowOrigins:     cfg.AllowedOrigins,
		AllowMethods:     []string{"GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Authorization"},
		AllowCredentials: true,
	}))

	r.GET("/healthz", func(c *gin.Context) { c.JSON(200, gin.H{"status": "ok"}) })

	// Rate limiters: tight on password/OTP guessing, looser on registration.
	loginLimiter := ratelimit.New(10, time.Minute)      // 10 req/min/IP
	otpLimiter := ratelimit.New(10, time.Minute)        // 10 req/min/IP
	registerLimiter := ratelimit.New(5, time.Minute)    // 5 req/min/IP
	refreshLimiter := ratelimit.New(30, time.Minute)    // 30 req/min/IP

	authGroup := r.Group("/auth")
	authGroup.POST("/register", ratelimit.Middleware(registerLimiter, "register"), authHandler.Register)
	authGroup.POST("/verify-otp", ratelimit.Middleware(otpLimiter, "verify-otp"), authHandler.VerifyOTP)
	authGroup.POST("/resend-otp", ratelimit.Middleware(registerLimiter, "resend-otp"), authHandler.ResendOTP)
	authGroup.POST("/set-password", ratelimit.Middleware(otpLimiter, "set-password"), authHandler.SetPassword)
	authGroup.POST("/forgot-password", ratelimit.Middleware(otpLimiter, "forgot-password"), authHandler.ForgotPassword)
	authGroup.POST("/reset-password", ratelimit.Middleware(otpLimiter, "reset-password"), authHandler.ResetPassword)
	authGroup.POST("/login", ratelimit.Middleware(loginLimiter, "login"), authHandler.Login)
	authGroup.POST("/refresh", ratelimit.Middleware(refreshLimiter, "refresh"), authHandler.Refresh)
	authGroup.POST("/logout", authHandler.Logout)

	// Everything below requires a valid access token.
	api := r.Group("/api")
	api.Use(middleware.RequireAuth(cfg.JWTSecret))
	userHandler.RegisterRoutes(api)
	habitsHandler.RegisterRoutes(api)
	fitnessHandler.RegisterRoutes(api)
	bodyMetricsHandler.RegisterRoutes(api)
	goalsHandler.RegisterRoutes(api)
	tasksHandler.RegisterRoutes(api)
	achievementsHandler.RegisterRoutes(api)
	dashboardHandler.RegisterRoutes(api)
	reportHandler := report.NewHandler(pool)
	reportHandler.RegisterRoutes(api)

	log.Printf("momentum-backend listening on :%s", cfg.Port)
	if err := r.Run(":" + cfg.Port); err != nil {
		log.Fatalf("server error: %v", err)
	}
}
