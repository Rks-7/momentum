package achievements

import (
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
	userID := c.GetString(middleware.UserIDKey)
	stats, err := h.repo.GetStats(c, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not load achievements"})
		return
	}
	c.JSON(http.StatusOK, stats)
}

func (h *Handler) LevelUp(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	stats, err := h.repo.LevelUp(c, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not level up"})
		return
	}
	c.JSON(http.StatusOK, stats)
}

func (h *Handler) UnlockBadge(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	badgeID := c.Param("id")
	badge, err := h.repo.UnlockBadge(c, userID, badgeID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not unlock badge"})
		return
	}
	if badge == nil {
		c.JSON(http.StatusOK, gin.H{"unlocked": false})
		return
	}
	c.JSON(http.StatusOK, gin.H{"unlocked": true, "badge": badge})
}
