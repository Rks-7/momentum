package achievements

import (
	"log"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
	"momentum-backend/internal/middleware"
)

type Handler struct {
	repo *Repo
}

func NewHandler(db *pgxpool.Pool) *Handler {
	return &Handler{repo: NewRepo(db)}
}

// NewHandlerFromRepo lets main.go share a single achievements.Repo
// instance between this handler and every other module that needs to
// award XP / unlock badges after a real user action.
func NewHandlerFromRepo(repo *Repo) *Handler {
	return &Handler{repo: repo}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	a := rg.Group("/achievements")
	a.GET("", h.Get)
	a.POST("/level-up", h.LevelUp)
	a.POST("/badges/:id/unlock", h.UnlockBadge)
}

func (h *Handler) Get(c *gin.Context) {
	log.Println("[achievements-flow] [Get] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	log.Printf("[achievements-flow] [Get] 2. Fetching achievement stats for user: %s", userID)

	stats, err := h.repo.GetStats(c, userID)
	if err != nil {
		log.Println("[achievements-flow] [Get] Error: Failed to load achievements from database")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not load achievements"})
		return
	}
	log.Println("[achievements-flow] [Get] 3. Success! Returning stats payload")
	c.JSON(http.StatusOK, stats)
}

func (h *Handler) LevelUp(c *gin.Context) {
	log.Println("[achievements-flow] [LevelUp] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	log.Printf("[achievements-flow] [LevelUp] 2. Attempting to level up user: %s", userID)

	stats, err := h.repo.LevelUp(c, userID)
	if err != nil {
		log.Println("[achievements-flow] [LevelUp] Error: Level up failed in database")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not level up"})
		return
	}
	log.Println("[achievements-flow] [LevelUp] 3. Success! Returning updated stats")
	c.JSON(http.StatusOK, stats)
}

func (h *Handler) UnlockBadge(c *gin.Context) {
	log.Println("[achievements-flow] [UnlockBadge] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	badgeID := c.Param("id")
	log.Printf("[achievements-flow] [UnlockBadge] 2. Attempting to unlock badge %s for user: %s", badgeID, userID)

	badge, err := h.repo.UnlockBadge(c, userID, badgeID)
	if err != nil {
		log.Println("[achievements-flow] [UnlockBadge] Error: Failed to unlock badge in database")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not unlock badge"})
		return
	}
	if badge == nil {
		log.Println("[achievements-flow] [UnlockBadge] 3. Badge requirements not met, returning unlocked: false")
		c.JSON(http.StatusOK, gin.H{"unlocked": false})
		return
	}
	log.Println("[achievements-flow] [UnlockBadge] 3. Success! Badge unlocked!")
	c.JSON(http.StatusOK, gin.H{"unlocked": true, "badge": badge})
}
