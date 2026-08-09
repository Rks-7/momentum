package goals

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
	"momentum-backend/internal/achievements"
	"momentum-backend/internal/middleware"
)

const (
	xpPerMilestone   = 15
	xpGoalCompleted  = 50
)

type Handler struct {
	repo         *Repo
	achievements *achievements.Repo
}

func NewHandler(db *pgxpool.Pool, ach *achievements.Repo) *Handler {
	return &Handler{repo: NewRepo(db), achievements: ach}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	g := rg.Group("/goals")
	g.GET("", h.List)
	g.POST("", h.Create)
	g.PATCH("/:id/milestones/:milestoneId", h.ToggleMilestone)
	g.DELETE("/:id", h.Delete)
}

func (h *Handler) List(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	goals, err := h.repo.List(c, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not load goals"})
		return
	}
	c.JSON(http.StatusOK, goals)
}

func (h *Handler) Create(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	var in GoalInput
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "title, category, and at least one milestone are required"})
		return
	}
	id, err := h.repo.Create(c, userID, in)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not create goal"})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"id": id})
}

// ToggleMilestone awards XP for completing a milestone, plus a completion
// bonus the moment every milestone on that goal is done. Un-checking a
// milestone (to fix a mistake) awards no XP either way.
func (h *Handler) ToggleMilestone(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	goalID := c.Param("id")
	milestoneID := c.Param("milestoneId")

	var wasDone bool
	_ = h.repo.db.QueryRow(c, `select done from goal_milestones where id = $1 and goal_id = $2`, milestoneID, goalID).Scan(&wasDone)

	if err := h.repo.ToggleMilestone(c, userID, goalID, milestoneID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not update milestone"})
		return
	}

	nowDone := !wasDone
	leveledUp := false
	var unlockedBadges []map[string]interface{}
	if nowDone {
		_, l1, _ := h.achievements.AwardXP(c, userID, xpPerMilestone)
		leveledUp = l1

		var total, done int
		_ = h.repo.db.QueryRow(c, `select count(*) from goal_milestones where goal_id = $1`, goalID).Scan(&total)
		_ = h.repo.db.QueryRow(c, `select count(*) from goal_milestones where goal_id = $1 and done`, goalID).Scan(&done)
		if total > 0 && total == done {
			_, l2, _ := h.achievements.AwardXP(c, userID, xpGoalCompleted)
			leveledUp = leveledUp || l2
		}

		goalBadges := h.achievements.CheckGoalBadges(c, userID)
		for _, b := range goalBadges {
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
	goalID := c.Param("id")
	if err := h.repo.Delete(c, userID, goalID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not delete goal"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"deleted": true})
}
