package user

import (
	"log"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
	"momentum-backend/internal/auth"
	"momentum-backend/internal/middleware"
)

type Handler struct {
	repo *auth.Repo
	db   *pgxpool.Pool
}

func NewHandler(repo *auth.Repo, db *pgxpool.Pool) *Handler {
	return &Handler{repo: repo, db: db}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	rg.GET("/me", h.Me)
	rg.POST("/onboarding/complete", h.CompleteOnboarding)
	rg.PATCH("/theme", h.SetTheme)
	rg.PUT("/password", h.ChangePassword)
	rg.DELETE("", h.DeleteAccount)
	rg.PATCH("/dashboard-order", h.SetDashboardOrder)
	rg.GET("/export", h.ExportData)
}

// GET /me — the frontend calls this on load to decide: show onboarding?
// which theme? what's the display name?
func (h *Handler) Me(c *gin.Context) {
	log.Println("[user-flow] [Me] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	log.Printf("[user-flow] [Me] 2. Fetching user profile for: %s", userID)

	u, err := h.repo.GetUserByID(c, userID)
	if err != nil || u == nil {
		log.Println("[user-flow] [Me] Error: User not found in database")
		c.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}
	
	log.Println("[user-flow] [Me] 3. Success! Returning profile")
	displayName := ""
	if u.DisplayName != nil {
		displayName = *u.DisplayName
	}
	c.JSON(http.StatusOK, auth.UserDTO{
		ID:                  u.ID,
		Email:               u.Email,
		DisplayName:         displayName,
		ThemePreference:     u.ThemePreference,
		OnboardingCompleted: u.OnboardingCompleted,
		DashboardOrder:      u.DashboardOrder,
	})
}

type dashboardOrderReq struct {
	Order []string `json:"order" binding:"required"`
}

func (h *Handler) SetDashboardOrder(c *gin.Context) {
	log.Println("[user-flow] [SetDashboardOrder] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	var req dashboardOrderReq
	if err := c.ShouldBindJSON(&req); err != nil {
		log.Println("[user-flow] [SetDashboardOrder] Error: Invalid request payload")
		c.JSON(http.StatusBadRequest, gin.H{"error": "order array is required"})
		return
	}
	
	log.Println("[user-flow] [SetDashboardOrder] 2. Updating dashboard layout in database")
	_, err := h.db.Exec(c, `update users set dashboard_order = $1 where id = $2`, req.Order, userID)
	if err != nil {
		log.Println("[user-flow] [SetDashboardOrder] Error: Database update failed")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to save layout"})
		return
	}
	log.Println("[user-flow] [SetDashboardOrder] 3. Success! Dashboard layout saved")
	c.JSON(http.StatusOK, gin.H{"message": "dashboard layout saved"})
}

// POST /onboarding/complete — called once, at the end of the 3-step
// onboarding flow. After this, onboarding_completed stays true forever,
// so the frontend never shows onboarding again for this user.
func (h *Handler) CompleteOnboarding(c *gin.Context) {
	log.Println("[user-flow] [CompleteOnboarding] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	log.Printf("[user-flow] [CompleteOnboarding] 2. Marking onboarding complete for user: %s", userID)

	if err := h.repo.MarkOnboardingCompleted(c, userID); err != nil {
		log.Println("[user-flow] [CompleteOnboarding] Error: Database update failed")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "server error"})
		return
	}
	log.Println("[user-flow] [CompleteOnboarding] 3. Success!")
	c.JSON(http.StatusOK, gin.H{"onboarding_completed": true})
}

type themeReq struct {
	Theme string `json:"theme" binding:"required,oneof=light dark"`
}

func (h *Handler) SetTheme(c *gin.Context) {
	log.Println("[user-flow] [SetTheme] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	var req themeReq
	if err := c.ShouldBindJSON(&req); err != nil {
		log.Println("[user-flow] [SetTheme] Error: Invalid request payload")
		c.JSON(http.StatusBadRequest, gin.H{"error": "theme must be 'light' or 'dark'"})
		return
	}
	log.Printf("[user-flow] [SetTheme] 2. Updating theme to %s", req.Theme)
	if err := h.repo.SetThemePreference(c, userID, req.Theme); err != nil {
		log.Println("[user-flow] [SetTheme] Error: Database update failed")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "server error"})
		return
	}
	log.Println("[user-flow] [SetTheme] 3. Success!")
	c.JSON(http.StatusOK, gin.H{"theme": req.Theme})
}

type changePasswordReq struct {
	CurrentPassword string `json:"current_password" binding:"required"`
	NewPassword     string `json:"new_password" binding:"required,min=8"`
}

func (h *Handler) ChangePassword(c *gin.Context) {
	log.Println("[user-flow] [ChangePassword] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	var req changePasswordReq
	if err := c.ShouldBindJSON(&req); err != nil {
		log.Println("[user-flow] [ChangePassword] Error: Invalid request payload")
		c.JSON(http.StatusBadRequest, gin.H{"error": "current password and new password (min 8 chars) required"})
		return
	}

	log.Println("[user-flow] [ChangePassword] 2. Verifying existing user")
	user, err := h.repo.GetUserByID(c, userID)
	if err != nil || user == nil || user.PasswordHash == nil {
		log.Println("[user-flow] [ChangePassword] Error: User not found")
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid user"})
		return
	}

	log.Println("[user-flow] [ChangePassword] 3. Checking current password")
	if !auth.CheckPassword(*user.PasswordHash, req.CurrentPassword) {
		log.Println("[user-flow] [ChangePassword] Error: Incorrect current password provided")
		c.JSON(http.StatusUnauthorized, gin.H{"error": "incorrect current password"})
		return
	}

	log.Println("[user-flow] [ChangePassword] 4. Hashing new password")
	newHash, err := auth.HashPassword(req.NewPassword)
	if err != nil {
		log.Println("[user-flow] [ChangePassword] Error: Failed to hash new password")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "server error"})
		return
	}

	displayName := ""
	if user.DisplayName != nil {
		displayName = *user.DisplayName
	}

	log.Println("[user-flow] [ChangePassword] 5. Updating password in database")
	if err := h.repo.SetPassword(c, userID, newHash, displayName); err != nil {
		log.Println("[user-flow] [ChangePassword] Error: Database update failed")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "server error"})
		return
	}

	log.Println("[user-flow] [ChangePassword] 6. Success!")
	c.JSON(http.StatusOK, gin.H{"message": "password updated"})
}

func (h *Handler) DeleteAccount(c *gin.Context) {
	log.Println("[user-flow] [DeleteAccount] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	log.Printf("[user-flow] [DeleteAccount] 2. Attempting to delete user: %s", userID)
	
	// Because of 'on delete cascade' on foreign keys, deleting the user deletes all their data.
	_, err := h.db.Exec(c, `delete from users where id = $1`, userID)
	if err != nil {
		log.Println("[user-flow] [DeleteAccount] Error: Database deletion failed")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete account"})
		return
	}

	log.Println("[user-flow] [DeleteAccount] 3. Success! Account deleted")
	c.JSON(http.StatusOK, gin.H{"message": "account deleted"})
}

func (h *Handler) ExportData(c *gin.Context) {
	log.Println("[user-flow] [ExportData] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	log.Printf("[user-flow] [ExportData] 2. Exporting data for user: %s", userID)

	user, err := h.repo.GetUserByID(c, userID)
	if err != nil || user == nil {
		log.Println("[user-flow] [ExportData] Error: User not found")
		c.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}

	log.Println("[user-flow] [ExportData] 3. Gathering data from all tables")

	// Basic approach: run a few queries and dump to a map
	data := make(map[string]interface{})
	data["user"] = map[string]interface{}{
		"email": user.Email,
		"display_name": user.DisplayName,
		"theme_preference": user.ThemePreference,
		"onboarding_completed": user.OnboardingCompleted,
	}

	// Export habits
	rows, _ := h.db.Query(c, `
		select id, name, category, streak, frequency_type, frequency_days, frequency_count, reminder_time, position, created_at 
		from habits where user_id = $1`, userID)
	var habits []map[string]interface{}
	for rows.Next() {
		var id, name, category, freqType string
		var streak, pos int
		var createdAt interface{}
		var freqDays interface{}
		var freqCount interface{}
		var reminderTime interface{}
		if err := rows.Scan(&id, &name, &category, &streak, &freqType, &freqDays, &freqCount, &reminderTime, &pos, &createdAt); err == nil {
			habits = append(habits, map[string]interface{}{
				"id": id, "name": name, "category": category, "streak": streak, 
				"frequency_type": freqType, "frequency_days": freqDays, 
				"frequency_count": freqCount, "reminder_time": reminderTime, 
				"position": pos, "created_at": createdAt,
			})
		}
	}
	rows.Close()
	data["habits"] = habits

	// Export body metrics
	rows, _ = h.db.Query(c, `
		select recorded_on, weight_kg, body_fat_pct, chest_cm, waist_cm, hips_cm, bicep_cm, thigh_cm 
		from body_metrics where user_id = $1`, userID)
	var bodyMetrics []map[string]interface{}
	for rows.Next() {
		var rec interface{}
		var w, bf, c_, wa, h_, bi, t interface{}
		if err := rows.Scan(&rec, &w, &bf, &c_, &wa, &h_, &bi, &t); err == nil {
			bodyMetrics = append(bodyMetrics, map[string]interface{}{
				"recorded_on": rec, "weight_kg": w, "body_fat_pct": bf,
				"chest_cm": c_, "waist_cm": wa, "hips_cm": h_,
				"bicep_cm": bi, "thigh_cm": t,
			})
		}
	}
	rows.Close()
	data["body_metrics"] = bodyMetrics

	// Export nutrition
	rows, _ = h.db.Query(c, `
		select recorded_on, calories, protein_g, carbs_g, fat_g, note 
		from nutrition_entries where user_id = $1`, userID)
	var nutrition []map[string]interface{}
	for rows.Next() {
		var rec, note interface{}
		var cal int
		var p, ca, f interface{}
		if err := rows.Scan(&rec, &cal, &p, &ca, &f, &note); err == nil {
			nutrition = append(nutrition, map[string]interface{}{
				"recorded_on": rec, "calories": cal, "protein_g": p, "carbs_g": ca, "fat_g": f, "note": note,
			})
		}
	}
	rows.Close()
	data["nutrition"] = nutrition

	log.Println("[user-flow] [ExportData] 4. Success! Serving JSON file")
	c.Header("Content-Disposition", `attachment; filename="momentum_export.json"`)
	c.JSON(http.StatusOK, data)
}
