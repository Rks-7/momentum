package goals

import (
	"log"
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
	log.Println("[goals-flow] [List] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	log.Printf("[goals-flow] [List] 2. Fetching goals for user: %s", userID)

	goals, err := h.repo.List(c, userID)
	if err != nil {
		log.Println("[goals-flow] [List] Error: Failed to fetch goals from database")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not load goals"})
		return
	}
	log.Printf("[goals-flow] [List] 3. Success! Returning %d goals", len(goals))
	c.JSON(http.StatusOK, goals)
}

func (h *Handler) Create(c *gin.Context) {
	log.Println("[goals-flow] [Create] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	var in GoalInput
	if err := c.ShouldBindJSON(&in); err != nil {
		log.Println("[goals-flow] [Create] Error: Invalid JSON or missing required fields")
		c.JSON(http.StatusBadRequest, gin.H{"error": "title, category, and at least one milestone are required"})
		return
	}
	log.Printf("[goals-flow] [Create] 2. Validated request for goal: %s", in.Title)

	log.Println("[goals-flow] [Create] 3. Inserting new goal into database")
	id, err := h.repo.Create(c, userID, in)
	if err != nil {
		log.Println("[goals-flow] [Create] Error: Database insertion failed")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not create goal"})
		return
	}
	log.Printf("[goals-flow] [Create] 4. Success! Created goal %s", id)
	c.JSON(http.StatusCreated, gin.H{"id": id})
}

// ToggleMilestone awards XP for completing a milestone, plus a completion
// bonus the moment every milestone on that goal is done. Un-checking a
// milestone (to fix a mistake) awards no XP either way.
func (h *Handler) ToggleMilestone(c *gin.Context) {
	log.Println("[goals-flow] [ToggleMilestone] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	goalID := c.Param("id")
	milestoneID := c.Param("milestoneId")
	log.Printf("[goals-flow] [ToggleMilestone] 2. Checking milestone %s on goal %s", milestoneID, goalID)

	var wasDone bool
	_ = h.repo.db.QueryRow(c, `select done from goal_milestones where id = $1 and goal_id = $2`, milestoneID, goalID).Scan(&wasDone)

	log.Println("[goals-flow] [ToggleMilestone] 3. Toggling milestone state in database")
	if err := h.repo.ToggleMilestone(c, userID, goalID, milestoneID); err != nil {
		log.Println("[goals-flow] [ToggleMilestone] Error: Failed to update milestone in database")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not update milestone"})
		return
	}

	nowDone := !wasDone
	leveledUp := false
	var unlockedBadges []map[string]interface{}
	if nowDone {
		log.Println("[goals-flow] [ToggleMilestone] 4. Milestone completed! Awarding XP")
		_, l1, _ := h.achievements.AwardXP(c, userID, xpPerMilestone)
		leveledUp = l1

		var total, done int
		_ = h.repo.db.QueryRow(c, `select count(*) from goal_milestones where goal_id = $1`, goalID).Scan(&total)
		_ = h.repo.db.QueryRow(c, `select count(*) from goal_milestones where goal_id = $1 and done`, goalID).Scan(&done)
		if total > 0 && total == done {
			log.Println("[goals-flow] [ToggleMilestone] 5. All milestones completed! Awarding Goal Completion XP")
			_, l2, _ := h.achievements.AwardXP(c, userID, xpGoalCompleted)
			leveledUp = leveledUp || l2
		}

		log.Println("[goals-flow] [ToggleMilestone] 6. Checking for new badges")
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

	log.Println("[goals-flow] [ToggleMilestone] 7. Success! Returning updated status")
	c.JSON(http.StatusOK, gin.H{"updated": true, "leveled_up": leveledUp, "unlocked_badges": unlockedBadges})
}

func (h *Handler) Delete(c *gin.Context) {
	log.Println("[goals-flow] [Delete] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	goalID := c.Param("id")
	log.Printf("[goals-flow] [Delete] 2. Attempting to delete goal %s", goalID)

	if err := h.repo.Delete(c, userID, goalID); err != nil {
		log.Println("[goals-flow] [Delete] Error: Failed to delete goal from database")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not delete goal"})
		return
	}
	log.Println("[goals-flow] [Delete] 3. Success! Goal deleted")
	c.JSON(http.StatusOK, gin.H{"deleted": true})
}
