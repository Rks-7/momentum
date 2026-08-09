package fitness

import (
	"io"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
	"momentum-backend/internal/achievements"
	"momentum-backend/internal/middleware"
)

const xpPerWorkout = 20

type Handler struct {
	repo         *Repo
	achievements *achievements.Repo
}

func NewHandler(db *pgxpool.Pool, ach *achievements.Repo) *Handler {
	return &Handler{repo: NewRepo(db), achievements: ach}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	fitness := rg.Group("/fitness")
	fitness.GET("/workouts", h.List)
	fitness.POST("/workouts", h.Create)
	fitness.PUT("/workouts/:id", h.Update)
	fitness.DELETE("/workouts/:id", h.Delete)
	fitness.POST("/import", h.Import)
}

func (h *Handler) List(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	workouts, err := h.repo.ListWorkouts(c, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not load workouts"})
		return
	}
	c.JSON(http.StatusOK, workouts)
}

// Create logs a real, "just did this" workout — the only path that awards
// XP and checks time-of-day badges (early_bird/night_owl), since a bulk
// CSV import is backfilling history, not a live achievement moment.
func (h *Handler) Create(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	var in WorkoutInput
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid workout payload"})
		return
	}
	id, err := h.repo.CreateWorkout(c, userID, in)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not save workout"})
		return
	}

	hour := 12
	if in.PerformedAt != nil {
		hour = in.PerformedAt.Hour()
	}
	_, leveledUp, _ := h.achievements.AwardXP(c, userID, xpPerWorkout)
	workoutBadges := h.achievements.CheckWorkoutBadges(c, userID, hour)

	var unlockedBadges []map[string]interface{}
	for _, b := range workoutBadges {
		unlockedBadges = append(unlockedBadges, map[string]interface{}{
			"id": b.ID, "name": b.Name, "sigil": b.Sigil, "tier": b.Tier,
		})
	}
	if leveledUp {
		levelBadges := h.achievements.CheckLevelBadges(c, userID)
		for _, b := range levelBadges {
			unlockedBadges = append(unlockedBadges, map[string]interface{}{
				"id": b.ID, "name": b.Name, "sigil": b.Sigil, "tier": b.Tier,
			})
		}
	}

	c.JSON(http.StatusCreated, gin.H{"id": id, "leveled_up": leveledUp, "unlocked_badges": unlockedBadges})
}

func (h *Handler) Update(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	workoutID := c.Param("id")
	var in WorkoutInput
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid workout payload"})
		return
	}
	if err := h.repo.ReplaceWorkout(c, userID, workoutID, in); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not update workout"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"updated": true})
}

func (h *Handler) Delete(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	workoutID := c.Param("id")
	if err := h.repo.DeleteWorkout(c, userID, workoutID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not delete workout"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"deleted": true})
}

// Import accepts a raw CSV file upload (multipart form field "file") and
// replaces the user's entire workout log with the parsed sessions —
// matching the original prototype's import behaviour. No XP is awarded
// for a bulk historical import, but badge conditions (time-of-day,
// workout count) are still checked against the imported data.
func (h *Handler) Import(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)

	file, _, err := c.Request.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "expected a multipart 'file' field"})
		return
	}
	defer file.Close()

	raw, err := io.ReadAll(file)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "could not read uploaded file"})
		return
	}

	sessions, err := ParseWorkoutCSV(string(raw))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "could not parse CSV"})
		return
	}
	if len(sessions) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "no workout rows found in that file"})
		return
	}

	if err := h.repo.ReplaceAllWorkouts(c, userID, sessions); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not import workouts"})
		return
	}

	for _, s := range sessions {
		hour := 12
		if s.PerformedAt != nil {
			hour = s.PerformedAt.Hour()
		}
		_ = h.achievements.CheckWorkoutBadges(c, userID, hour)
	}

	c.JSON(http.StatusOK, gin.H{"imported": len(sessions)})
}
