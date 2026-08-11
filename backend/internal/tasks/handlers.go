package tasks

import (
	"log"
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
	log.Println("[tasks-flow] [List] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	log.Printf("[tasks-flow] [List] 2. Fetching tasks for user: %s", userID)

	out, err := h.repo.List(c, userID)
	if err != nil {
		log.Println("[tasks-flow] [List] Error: Failed to fetch tasks from database")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not load tasks"})
		return
	}
	log.Printf("[tasks-flow] [List] 3. Success! Returning %d task dates", len(out))
	c.JSON(http.StatusOK, out)
}

func (h *Handler) Create(c *gin.Context) {
	log.Println("[tasks-flow] [Create] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	var in TaskInput
	if err := c.ShouldBindJSON(&in); err != nil {
		log.Println("[tasks-flow] [Create] Error: Invalid JSON or missing required fields")
		c.JSON(http.StatusBadRequest, gin.H{"error": "task_date, title, and priority are required"})
		return
	}
	log.Printf("[tasks-flow] [Create] 2. Validated request for task: %s", in.Title)

	log.Println("[tasks-flow] [Create] 3. Inserting new task into database")
	id, err := h.repo.Create(c, userID, in)
	if err != nil {
		log.Println("[tasks-flow] [Create] Error: Database insertion failed")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not create task"})
		return
	}
	log.Printf("[tasks-flow] [Create] 4. Success! Created task %s", id)
	c.JSON(http.StatusCreated, gin.H{"id": id})
}

// Toggle awards a small XP amount only when a task transitions to done,
// same anti-farming rule as habits (un-checking never awards XP).
func (h *Handler) Toggle(c *gin.Context) {
	log.Println("[tasks-flow] [Toggle] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	taskID := c.Param("id")
	log.Printf("[tasks-flow] [Toggle] 2. Toggling status for task %s", taskID)

	var wasDone bool
	_ = h.repo.db.QueryRow(c, `select done from tasks where id = $1 and user_id = $2`, taskID, userID).Scan(&wasDone)

	log.Println("[tasks-flow] [Toggle] 3. Updating task status in database")
	if err := h.repo.ToggleDone(c, userID, taskID); err != nil {
		log.Println("[tasks-flow] [Toggle] Error: Failed to update task in database")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not update task"})
		return
	}

	leveledUp := false
	var unlockedBadges []map[string]interface{}
	if !wasDone {
		log.Println("[tasks-flow] [Toggle] 4. Task completed! Awarding XP")
		_, leveledUp, _ = h.achievements.AwardXP(c, userID, xpPerTask)
		
		log.Println("[tasks-flow] [Toggle] 5. Checking for new badges")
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

	log.Println("[tasks-flow] [Toggle] 6. Success! Returning updated status")
	c.JSON(http.StatusOK, gin.H{"updated": true, "leveled_up": leveledUp, "unlocked_badges": unlockedBadges})
}

func (h *Handler) Delete(c *gin.Context) {
	log.Println("[tasks-flow] [Delete] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	taskID := c.Param("id")
	log.Printf("[tasks-flow] [Delete] 2. Attempting to delete task %s", taskID)

	if err := h.repo.Delete(c, userID, taskID); err != nil {
		log.Println("[tasks-flow] [Delete] Error: Failed to delete task from database")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not delete task"})
		return
	}
	log.Println("[tasks-flow] [Delete] 3. Success! Task deleted")
	c.JSON(http.StatusOK, gin.H{"deleted": true})
}

func (h *Handler) Reorder(c *gin.Context) {
	log.Println("[tasks-flow] [Reorder] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	var in ReorderInput
	if err := c.ShouldBindJSON(&in); err != nil {
		log.Println("[tasks-flow] [Reorder] Error: Invalid JSON or missing required fields")
		c.JSON(http.StatusBadRequest, gin.H{"error": "task_date and task_ids are required"})
		return
	}
	
	log.Printf("[tasks-flow] [Reorder] 2. Reordering %d tasks", len(in.TaskIDs))
	if err := h.repo.Reorder(c, userID, in); err != nil {
		log.Println("[tasks-flow] [Reorder] Error: Failed to reorder tasks in database")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not reorder tasks"})
		return
	}
	
	log.Println("[tasks-flow] [Reorder] 3. Success! Tasks reordered")
	c.JSON(http.StatusOK, gin.H{"reordered": true})
}
