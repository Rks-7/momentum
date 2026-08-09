package tasks

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
	"momentum-backend/internal/achievements"
	"momentum-backend/internal/middleware"
)

const xpPerTask = 5

type Handler struct {
	repo         *Repo
	achievements *achievements.Repo
}

func NewHandler(db *pgxpool.Pool, ach *achievements.Repo) *Handler {
	return &Handler{repo: NewRepo(db), achievements: ach}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	t := rg.Group("/tasks")
	t.GET("", h.List)
	t.POST("", h.Create)
	t.POST("/:id/toggle", h.Toggle)
	t.DELETE("/:id", h.Delete)
	t.POST("/reorder", h.Reorder)
}

func (h *Handler) List(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	out, err := h.repo.List(c, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not load tasks"})
		return
	}
	c.JSON(http.StatusOK, out)
}

func (h *Handler) Create(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	var in TaskInput
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "task_date, title, and priority are required"})
		return
	}
	id, err := h.repo.Create(c, userID, in)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not create task"})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"id": id})
}

// Toggle awards a small XP amount only when a task transitions to done,
// same anti-farming rule as habits (un-checking never awards XP).
func (h *Handler) Toggle(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	taskID := c.Param("id")

	var wasDone bool
	_ = h.repo.db.QueryRow(c, `select done from tasks where id = $1 and user_id = $2`, taskID, userID).Scan(&wasDone)

	if err := h.repo.ToggleDone(c, userID, taskID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not update task"})
		return
	}

	leveledUp := false
	var unlockedBadges []map[string]interface{}
	if !wasDone {
		_, leveledUp, _ = h.achievements.AwardXP(c, userID, xpPerTask)
		taskBadges := h.achievements.CheckTaskBadges(c, userID)
		for _, b := range taskBadges {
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
	}

	c.JSON(http.StatusOK, gin.H{"updated": true, "leveled_up": leveledUp, "unlocked_badges": unlockedBadges})
}

func (h *Handler) Delete(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	if err := h.repo.Delete(c, userID, c.Param("id")); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not delete task"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"deleted": true})
}

func (h *Handler) Reorder(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	var in ReorderInput
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "task_date and task_ids are required"})
		return
	}
	if err := h.repo.Reorder(c, userID, in); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not reorder tasks"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"reordered": true})
}
