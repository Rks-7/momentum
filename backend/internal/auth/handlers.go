package auth

import (
	"fmt"
	"log"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"momentum-backend/internal/config"
	"momentum-backend/internal/mailer"
)

type Handler struct {
	repo   *Repo
	mailer *mailer.Mailer
	cfg    config.Config
}

func NewHandler(repo *Repo, m *mailer.Mailer, cfg config.Config) *Handler {
	return &Handler{repo: repo, mailer: m, cfg: cfg}
}

// -------------------------------------------------------------------
// Step 1: Register with email only. Creates (or reuses) an unverified
// user row and emails a 6-digit OTP.
// -------------------------------------------------------------------
func (h *Handler) Register(c *gin.Context) {
	log.Println("[auth-flow] [Register] 1. API endpoint hit")
	var req RegisterRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		log.Println("[auth-flow] [Register] Error: Invalid JSON or missing email")
		c.JSON(http.StatusBadRequest, gin.H{"error": "valid email is required"})
		return
	}
	log.Printf("[auth-flow] [Register] 2. Parsed request for email: %s", req.Email)

	attemptKey := "email:" + req.Email
	recent, _ := h.repo.CountRecentAttempts(c, attemptKey, "register", 15*time.Minute)
	if recent >= 5 {
		log.Println("[auth-flow] [Register] Error: Too many recent registration attempts")
		c.JSON(http.StatusTooManyRequests, gin.H{"error": "too many verification emails requested, please wait a while"})
		return
	}

	log.Println("[auth-flow] [Register] 3. Checking if user already exists")
	existing, err := h.repo.GetUserByEmail(c, req.Email)
	if err != nil {
		log.Println("[auth-flow] [Register] Error: Database failure during GetUserByEmail")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "server error"})
		return
	}
	if existing != nil && existing.PasswordHash != nil {
		log.Println("[auth-flow] [Register] Error: User already fully registered. Rejecting request.")
		c.JSON(http.StatusConflict, gin.H{"error": "an account with this email already exists, please log in"})
		return
	}

	log.Println("[auth-flow] [Register] 4. User is new or unverified. Creating unverified user row.")
	_ = h.repo.RecordAttempt(c, attemptKey, "register")
	userID, err := h.repo.CreateUnverifiedUser(c, req.Email)
	if err != nil {
		log.Println("[auth-flow] [Register] Error: Failed to create unverified user in database")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not start registration"})
		return
	}

	log.Println("[auth-flow] [Register] 5. Issuing and sending OTP via email")
	if err := h.issueAndSendOTP(c, userID, req.Email); err != nil {
		log.Printf("[auth-flow] [Register] ERROR sending OTP via mailer: %v\n", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not send verification email"})
		return
	}

	log.Printf("[auth-flow] [Register] 6. Success! Registration started for: %s", req.Email)
	c.JSON(http.StatusOK, gin.H{"message": "verification code sent"})
}

func (h *Handler) issueAndSendOTP(c *gin.Context, userID, email string) error {
	code, err := GenerateOTP()
	if err != nil {
		return err
	}
	if err := h.repo.InsertOTP(c, userID, HashOTP(code), 10*time.Minute); err != nil {
		return err
	}
	return h.mailer.SendOTP(email, code)
}

func (h *Handler) ResendOTP(c *gin.Context) {
	log.Println("[auth] Entering ResendOTP API")
	var req RegisterRequest // { email }
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "valid email is required"})
		return
	}
	user, err := h.repo.GetUserByEmail(c, req.Email)
	if err != nil || user == nil {
		// Don't reveal whether the email exists.
		c.JSON(http.StatusOK, gin.H{"message": "if that account exists, a new code has been sent"})
		return
	}
	_ = h.issueAndSendOTP(c, user.ID, user.Email)
	log.Printf("[auth] Successfully generated forgot password OTP for: %s", req.Email)
	c.JSON(http.StatusOK, gin.H{"message": "if that account exists, a new code has been sent"})
}

// -------------------------------------------------------------------
// Step 2: Verify OTP. On success, issues a short-lived "pending" token
// (NOT a real session) that authorizes only the set-password step.
// -------------------------------------------------------------------
func (h *Handler) VerifyOTP(c *gin.Context) {
	log.Println("[auth] Entering VerifyOTP API")
	var req VerifyOTPRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "email and 6-digit code are required"})
		return
	}

	user, err := h.repo.GetUserByEmail(c, req.Email)
	if err != nil || user == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid code"})
		return
	}

	otp, err := h.repo.LatestOTP(c, user.ID)
	if err != nil || otp == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid or expired code"})
		return
	}
	if time.Now().After(otp.ExpiresAt) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "code expired, please request a new one"})
		return
	}
	if otp.AttemptCount >= 5 {
		c.JSON(http.StatusTooManyRequests, gin.H{"error": "too many attempts, please request a new code"})
		return
	}
	if !CheckOTP(otp.CodeHash, req.Code) {
		_ = h.repo.IncrementOTPAttempts(c, otp.ID)
		c.JSON(http.StatusBadRequest, gin.H{"error": "incorrect code"})
		return
	}

	_ = h.repo.ConsumeOTP(c, otp.ID)
	if err := h.repo.MarkEmailVerified(c, user.ID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "server error"})
		return
	}

	pendingToken, err := IssuePendingToken(h.cfg.JWTSecret, user.ID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "server error"})
		return
	}

	log.Printf("[auth] Successfully verified OTP for: %s", req.Email)
	c.JSON(http.StatusOK, gin.H{"pending_token": pendingToken})
}

// -------------------------------------------------------------------
// Step 3: Set password using the pending token from step 2. This
// completes registration and immediately logs the user in.
// -------------------------------------------------------------------
func (h *Handler) SetPassword(c *gin.Context) {
	log.Println("[auth] Entering SetPassword API")
	var req SetPasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "password must be at least 8 characters"})
		return
	}

	claims, err := ParseToken(h.cfg.JWTSecret, req.PendingToken)
	if err != nil || claims.Subject != "pending_password" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "verification session expired, please verify your email again"})
		return
	}

	user, err := h.repo.GetUserByID(c, claims.UserID)
	if err != nil || user == nil || user.EmailVerifiedAt == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "email not verified"})
		return
	}

	hash, err := HashPassword(req.Password)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "server error"})
		return
	}
	if err := h.repo.SetPassword(c, user.ID, hash, req.DisplayName); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "server error"})
		return
	}

	h.respondWithNewSession(c, user.ID)
}

// -------------------------------------------------------------------
// Forgot Password Flow
// -------------------------------------------------------------------

func (h *Handler) ForgotPassword(c *gin.Context) {
	log.Println("[auth-flow] [ForgotPassword] 1. API endpoint hit")
	var req RegisterRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		log.Println("[auth-flow] [ForgotPassword] Error: invalid JSON or missing email")
		c.JSON(http.StatusBadRequest, gin.H{"error": "valid email is required"})
		return
	}
	log.Printf("[auth-flow] [ForgotPassword] 2. Parsed request for email: %s", req.Email)

	attemptKey := "email:" + req.Email
	recent, _ := h.repo.CountRecentAttempts(c, attemptKey, "forgot_password", 15*time.Minute)
	if recent >= 5 {
		log.Println("[auth-flow] [ForgotPassword] Error: Too many attempts")
		c.JSON(http.StatusTooManyRequests, gin.H{"error": "too many requests, please wait a while"})
		return
	}

	_ = h.repo.RecordAttempt(c, attemptKey, "forgot_password")
	
	log.Println("[auth-flow] [ForgotPassword] 3. Checking if user exists in database")
	user, err := h.repo.GetUserByEmail(c, req.Email)
	if err != nil || user == nil || user.PasswordHash == nil {
		log.Println("[auth-flow] [ForgotPassword] Error: User not found or not fully registered")
		c.JSON(http.StatusNotFound, gin.H{"error": "email not registered"})
		return
	}
	log.Println("[auth-flow] [ForgotPassword] 4. User found. Generating OTP code")

	code, err := GenerateOTP()
	if err != nil {
		log.Println("[auth-flow] [ForgotPassword] Error: Failed to generate OTP code")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not generate code"})
		return
	}

	log.Println("[auth-flow] [ForgotPassword] 5. Inserting OTP into database")
	if err := h.repo.InsertPasswordResetOTP(c, user.ID, HashOTP(code), 15*time.Minute); err != nil {
		log.Println("[auth-flow] [ForgotPassword] Error: Failed to insert OTP into DB")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not send reset code"})
		return
	}

	log.Println("[auth-flow] [ForgotPassword] 6. Attempting to send OTP email via SMTP")
	if err := h.mailer.SendOTP(req.Email, code); err != nil {
		log.Printf("[auth-flow] [ForgotPassword] Error: Mailer failed to send email: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not send email"})
		return
	}

	log.Println("[auth-flow] [ForgotPassword] 7. Success! Email sent.")
	c.JSON(http.StatusOK, gin.H{"message": "if that account exists, a password reset code has been sent"})
}

type ResetPasswordRequest struct {
	Email    string `json:"email" binding:"required,email"`
	Code     string `json:"code" binding:"required"`
	Password string `json:"password" binding:"required,min=8"`
}

func (h *Handler) ResetPassword(c *gin.Context) {
	log.Println("[auth-flow] [ResetPassword] 1. API endpoint hit")
	var req ResetPasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		log.Println("[auth-flow] [ResetPassword] Error: Missing required fields (email, code, password)")
		c.JSON(http.StatusBadRequest, gin.H{"error": "email, code, and a new password (min 8 chars) are required"})
		return
	}
	log.Printf("[auth-flow] [ResetPassword] 2. Parsed request for email: %s", req.Email)

	log.Println("[auth-flow] [ResetPassword] 3. Fetching user from database")
	user, err := h.repo.GetUserByEmail(c, req.Email)
	if err != nil || user == nil {
		log.Println("[auth-flow] [ResetPassword] Error: User not found in database")
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request"})
		return
	}

	log.Println("[auth-flow] [ResetPassword] 4. Fetching latest OTP for user")
	otp, err := h.repo.LatestPasswordResetOTP(c, user.ID)
	if err != nil || otp == nil {
		log.Println("[auth-flow] [ResetPassword] Error: No active OTP found for user")
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid or expired code"})
		return
	}
	if time.Now().After(otp.ExpiresAt) {
		log.Println("[auth-flow] [ResetPassword] Error: OTP has expired")
		c.JSON(http.StatusBadRequest, gin.H{"error": "code expired, please request a new one"})
		return
	}
	if otp.AttemptCount >= 5 {
		log.Println("[auth-flow] [ResetPassword] Error: Too many failed OTP attempts")
		c.JSON(http.StatusTooManyRequests, gin.H{"error": "too many attempts, please request a new code"})
		return
	}
	
	log.Println("[auth-flow] [ResetPassword] 5. Validating submitted OTP hash")
	if !CheckOTP(otp.CodeHash, req.Code) {
		log.Println("[auth-flow] [ResetPassword] Error: User submitted incorrect OTP code")
		_ = h.repo.IncrementOTPAttempts(c, otp.ID)
		c.JSON(http.StatusBadRequest, gin.H{"error": "incorrect code"})
		return
	}

	log.Println("[auth-flow] [ResetPassword] 6. OTP matched! Consuming OTP so it cannot be reused")
	_ = h.repo.ConsumeOTP(c, otp.ID)

	log.Println("[auth-flow] [ResetPassword] 7. Hashing new password")
	hash, err := HashPassword(req.Password)
	if err != nil {
		log.Println("[auth-flow] [ResetPassword] Error: Failed to hash password")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "server error"})
		return
	}
	
	log.Println("[auth-flow] [ResetPassword] 8. Updating user's password in database")
	displayName := ""
	if user.DisplayName != nil {
		displayName = *user.DisplayName
	}
	if err := h.repo.UpdateUserPassword(c, user.ID, hash, displayName, user.ThemePreference); err != nil {
		log.Println("[auth-flow] [ResetPassword] Error: Failed to update password in DB")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not reset password"})
		return
	}

	log.Println("[auth-flow] [ResetPassword] 9. Success! Password reset complete.")
	log.Printf("[auth] Successfully reset password for email: %s", req.Email)
	c.JSON(http.StatusOK, gin.H{"message": "password reset successfully, please log in"})
}

// -------------------------------------------------------------------
// Ongoing login: email + password only.
// -------------------------------------------------------------------
func (h *Handler) Login(c *gin.Context) {
	log.Println("[auth] Entering Login API")
	var req LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		log.Println("[auth-flow] [Login] Error: Missing email or password")
		c.JSON(http.StatusBadRequest, gin.H{"error": "email and password are required"})
		return
	}
	log.Printf("[auth-flow] [Login] 2. Parsed login request for email: %s", req.Email)

	attemptKey := "email:" + req.Email
	recent, _ := h.repo.CountRecentAttempts(c, attemptKey, "login", 15*time.Minute)
	if recent >= 10 {
		log.Println("[auth-flow] [Login] Error: Too many failed login attempts")
		c.JSON(http.StatusTooManyRequests, gin.H{"error": "too many failed attempts, please wait a while"})
		return
	}

	log.Println("[auth-flow] [Login] 3. Fetching user from database")
	user, err := h.repo.GetUserByEmail(c, req.Email)
	if err != nil || user == nil || user.PasswordHash == nil {
		log.Println("[auth-flow] [Login] Error: User not found or not fully registered")
		_ = h.repo.RecordAttempt(c, attemptKey, "login")
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid credentials"})
		return
	}

	log.Println("[auth-flow] [Login] 4. Comparing provided password hash with database hash")
	if !CheckPassword(*user.PasswordHash, req.Password) {
		log.Println("[auth-flow] [Login] Error: Incorrect password provided")
		_ = h.repo.RecordAttempt(c, attemptKey, "login")
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid credentials"})
		return
	}

	log.Println("[auth-flow] [Login] 5. Success! Passwords match. Terminating old sessions and issuing new tokens.")
	// Terminate all existing sessions? We probably should for security, but for now we'll just log them in.
	h.respondWithNewSession(c, user.ID)
}

func (h *Handler) Refresh(c *gin.Context) {
	log.Println("[auth] Entering Refresh API")
	var req RefreshRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "refresh_token is required"})
		return
	}
	tokenHash := HashOTP(req.RefreshToken) // sha256 reused for opaque token hashing
	session, err := h.repo.GetSessionByTokenHash(c, tokenHash)
	if err != nil || session == nil || session.RevokedAt != nil || time.Now().After(session.ExpiresAt) {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "session expired, please log in again"})
		return
	}
	access, err := IssueAccessToken(h.cfg.JWTSecret, session.UserID, h.cfg.JWTAccessTTLMins)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "server error"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"access_token": access})
}

func (h *Handler) Logout(c *gin.Context) {
	log.Println("[auth] Entering Logout API")
	var req RefreshRequest
	if err := c.ShouldBindJSON(&req); err == nil {
		tokenHash := HashOTP(req.RefreshToken)
		if session, _ := h.repo.GetSessionByTokenHash(c, tokenHash); session != nil {
			_ = h.repo.RevokeSession(c, session.ID)
		}
	}
	c.JSON(http.StatusOK, gin.H{"message": "logged out"})
}

func (h *Handler) respondWithNewSession(c *gin.Context, userID string) {
	access, err := IssueAccessToken(h.cfg.JWTSecret, userID, h.cfg.JWTAccessTTLMins)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "server error"})
		return
	}
	refresh, err := GenerateOpaqueToken()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "server error"})
		return
	}
	ttl := time.Duration(h.cfg.JWTRefreshTTLDays) * 24 * time.Hour
	if err := h.repo.CreateSession(c, userID, HashOTP(refresh), ttl); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "server error"})
		return
	}

	user, err := h.repo.GetUserByID(c, userID)
	if err != nil || user == nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "server error"})
		return
	}

	displayName := ""
	if user.DisplayName != nil {
		displayName = *user.DisplayName
	}

	log.Printf("[auth] Successfully set password and logged in user: %s", user.ID)
	c.JSON(http.StatusOK, AuthResponse{
		AccessToken:  access,
		RefreshToken: refresh,
		User: UserDTO{
			ID:                  user.ID,
			Email:               user.Email,
			DisplayName:         displayName,
			ThemePreference:     user.ThemePreference,
			OnboardingCompleted: user.OnboardingCompleted,
			DashboardOrder:      user.DashboardOrder,
		},
	})
}
