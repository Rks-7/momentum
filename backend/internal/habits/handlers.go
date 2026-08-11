package habits

import (
	"encoding/json"
	"log"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
	"momentum-backend/internal/achievements"
	"momentum-backend/internal/middleware"
)

const xpPerHabitCompletion = 10

type Habit struct {
	ID             string  `json:"id"`
	Name           string  `json:"name"`
	Category       string  `json:"category"`
	Streak         int     `json:"streak"`
	Week           [7]bool `json:"week"` // completion for the last 7 days, Mon..Sun
	Done           bool    `json:"done"` // completed today
	FrequencyType  string  `json:"frequency_type"`
	FrequencyDays  []int   `json:"frequency_days"` // e.g. [1, 3, 5] for Mon/Wed/Fri
	FrequencyCount int     `json:"frequency_count"`
	ReminderTime   *string `json:"reminder_time"`
	Position       int     `json:"position"`
	GoalID         *string `json:"goal_id"`
}

type Handler struct {
	db           *pgxpool.Pool
	achievements *achievements.Repo
}

func NewHandler(db *pgxpool.Pool, ach *achievements.Repo) *Handler {
	return &Handler{db: db, achievements: ach}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	rg.GET("/habits", h.List)
	rg.POST("/habits", h.Create)
	rg.PUT("/habits/:id", h.Edit)
	rg.PUT("/habits/reorder", h.Reorder)
	rg.POST("/habits/:id/toggle", h.ToggleToday)
	rg.GET("/habits/:id/history", h.History)
	rg.DELETE("/habits/:id", h.Delete)
}

// History returns every completion date for a single habit, so the
// frontend can render a month-by-month heatmap.
func (h *Handler) History(c *gin.Context) {
	log.Println("[habits-flow] [History] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	habitID := c.Param("id")

	log.Printf("[habits-flow] [History] 2. Checking if user owns habit %s", habitID)
	var owns bool
	_ = h.db.QueryRow(c, `select exists(select 1 from habits where id = $1 and user_id = $2)`, habitID, userID).Scan(&owns)
	if !owns {
		log.Println("[habits-flow] [History] Error: Habit not found or access denied")
		c.JSON(http.StatusNotFound, gin.H{"error": "habit not found"})
		return
	}

	log.Println("[habits-flow] [History] 3. Fetching completion history from database")

	rows, err := h.db.Query(c, `
		select completed_on from habit_completions where habit_id = $1 order by completed_on asc
	`, habitID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not load history"})
		return
	}
	defer rows.Close()

	var dates []string
	for rows.Next() {
		var d time.Time
		if err := rows.Scan(&d); err == nil {
			dates = append(dates, d.Format("2006-01-02"))
		}
	}
	if dates == nil {
		dates = []string{}
	}
	c.JSON(http.StatusOK, gin.H{"dates": dates})
}

type createReq struct {
	Name           string  `json:"name" binding:"required"`
	Category       string  `json:"category" binding:"required"`
	FrequencyType  string  `json:"frequency_type"`
	FrequencyDays  []int   `json:"frequency_days"`
	FrequencyCount int     `json:"frequency_count"`
	ReminderTime   *string `json:"reminder_time"`
	GoalID         *string `json:"goal_id"`
}

func (h *Handler) Create(c *gin.Context) {
	log.Println("[habits-flow] [Create] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	var req createReq
	if err := c.ShouldBindJSON(&req); err != nil {
		log.Println("[habits-flow] [Create] Error: Invalid JSON or missing required fields")
		c.JSON(http.StatusBadRequest, gin.H{"error": "name and category are required"})
		return
	}
	log.Printf("[habits-flow] [Create] 2. Validated request for habit: %s", req.Name)
	if req.FrequencyType == "" {
		req.FrequencyType = "daily"
	}
	freqDaysJSON, _ := json.Marshal(req.FrequencyDays)
	if freqDaysJSON == nil {
		freqDaysJSON = []byte("[]")
	}
	var id string
	err := h.db.QueryRow(c, `
		insert into habits (user_id, name, category, frequency_type, frequency_days, frequency_count, reminder_time, goal_id) 
		values ($1, $2, $3, $4, $5::jsonb, $6, $7, $8) returning id
	`, userID, req.Name, req.Category, req.FrequencyType, string(freqDaysJSON), req.FrequencyCount, req.ReminderTime, req.GoalID).Scan(&id)
	if err != nil {
		log.Printf("[habits-flow] [Create] Error: Database insertion failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not create habit: " + err.Error()})
		return
	}
	log.Printf("[habits-flow] [Create] 4. Success! Created habit %s", id)
	c.JSON(http.StatusCreated, gin.H{"id": id})
}

func (h *Handler) List(c *gin.Context) {
	log.Println("[habits-flow] [List] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)

	log.Printf("[habits-flow] [List] 2. Fetching all habits for user: %s", userID)
	rows, err := h.db.Query(c, `
		select id, name, category, streak, frequency_type, frequency_days, frequency_count, reminder_time, position, goal_id 
		from habits where user_id = $1 order by position asc, created_at asc
	`, userID)
	if err != nil {
		log.Println("[habits-flow] [List] Error: Failed to fetch habits from database")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not load habits"})
		return
	}
	defer rows.Close()

	var result []Habit
	today := time.Now().UTC().Truncate(24 * time.Hour)
	weekStart := today.AddDate(0, 0, -6)

	for rows.Next() {
		var habit Habit
		var rawFreqDays []byte
		var id, name, category string
		var freqType string
		var streak, position int
		var freqCount *int   // nullable
		var remTime *string
		var goalID *string
		if err := rows.Scan(&id, &name, &category, &streak, &freqType, &rawFreqDays, &freqCount, &remTime, &position, &goalID); err != nil {
			// log the error so it shows in backend console
			c.Error(err)
			continue
		}
		habit.ID, habit.Name, habit.Category, habit.Streak = id, name, category, streak
		habit.FrequencyType, habit.ReminderTime, habit.Position, habit.GoalID = freqType, remTime, position, goalID
		if freqCount != nil {
			habit.FrequencyCount = *freqCount
		}
		if rawFreqDays != nil {
			_ = json.Unmarshal(rawFreqDays, &habit.FrequencyDays)
		}
		if habit.FrequencyDays == nil {
			habit.FrequencyDays = []int{}
		}

		completions, _ := h.db.Query(c, `
			select completed_on from habit_completions
			where habit_id = $1 and completed_on >= $2
		`, id, weekStart)
		completedDates := map[string]bool{}
		for completions.Next() {
			var d time.Time
			if err := completions.Scan(&d); err == nil {
				completedDates[d.Format("2006-01-02")] = true
			}
		}
		completions.Close()

		for i := 0; i < 7; i++ {
			day := weekStart.AddDate(0, 0, i)
			habit.Week[i] = completedDates[day.Format("2006-01-02")]
		}
		habit.Done = completedDates[today.Format("2006-01-02")]

		result = append(result, habit)
	}

	if result == nil {
		result = []Habit{}
	}
	c.JSON(http.StatusOK, result)
}


// ToggleToday flips today's completion for a habit, adjusts the streak,
// and — only when marking a habit DONE (not un-marking it, to avoid XP
// farming via toggle-spam) — awards XP and checks whether any badge
// condition is now met.
func (h *Handler) ToggleToday(c *gin.Context) {
	log.Println("[habits-flow] [ToggleToday] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	habitID := c.Param("id")
	today := time.Now().UTC().Format("2006-01-02")
	log.Printf("[habits-flow] [ToggleToday] 2. Checking habit %s for today (%s)", habitID, today)

	var owns bool
	_ = h.db.QueryRow(c, `select exists(select 1 from habits where id = $1 and user_id = $2)`, habitID, userID).Scan(&owns)
	if !owns {
		log.Println("[habits-flow] [ToggleToday] Error: Habit not found or access denied")
		c.JSON(http.StatusNotFound, gin.H{"error": "habit not found"})
		return
	}

	log.Println("[habits-flow] [ToggleToday] 3. Checking if habit is already completed today")

	var already bool
	_ = h.db.QueryRow(c, `
		select exists(select 1 from habit_completions where habit_id = $1 and completed_on = $2)
	`, habitID, today).Scan(&already)

	nowDone := !already
	if already {
		_, err := h.db.Exec(c, `delete from habit_completions where habit_id = $1 and completed_on = $2`, habitID, today)
		if err == nil {
			h.db.Exec(c, `update habits set streak = greatest(0, streak - 1) where id = $1`, habitID)
		}
	} else {
		_, err := h.db.Exec(c, `insert into habit_completions (habit_id, completed_on) values ($1, $2)`, habitID, today)
		if err == nil {
			h.db.Exec(c, `update habits set streak = streak + 1 where id = $1`, habitID)
		}
	}

	var leveledUp bool
	var unlockedBadges []map[string]interface{}
	if nowDone {
		_, leveledUp, _ = h.achievements.AwardXP(c, userID, xpPerHabitCompletion)
		habitBadges := h.achievements.CheckHabitBadges(c, userID)
		for _, b := range habitBadges {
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

	c.JSON(http.StatusOK, gin.H{"done": nowDone, "leveled_up": leveledUp, "unlocked_badges": unlockedBadges})
}

func (h *Handler) Delete(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	habitID := c.Param("id")
	_, err := h.db.Exec(c, `delete from habits where id = $1 and user_id = $2`, habitID, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not delete habit"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"deleted": true})
}

type editReq struct {
	Name           string  `json:"name" binding:"required"`
	Category       string  `json:"category" binding:"required"`
	FrequencyType  string  `json:"frequency_type"`
	FrequencyDays  []int   `json:"frequency_days"`
	FrequencyCount int     `json:"frequency_count"`
	ReminderTime   *string `json:"reminder_time"`
	GoalID         *string `json:"goal_id"`
}

func (h *Handler) Edit(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	habitID := c.Param("id")
	
	var req editReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request"})
		return
	}
	if req.FrequencyType == "" {
		req.FrequencyType = "daily"
	}
	
	freqDaysJSON, _ := json.Marshal(req.FrequencyDays)
	if freqDaysJSON == nil {
		freqDaysJSON = []byte("[]")
	}
	
	res, err := h.db.Exec(c, `
		update habits set name=$1, category=$2, frequency_type=$3, frequency_days=$4::jsonb, frequency_count=$5, reminder_time=$6, goal_id=$7 
		where id=$8 and user_id=$9
	`, req.Name, req.Category, req.FrequencyType, string(freqDaysJSON), req.FrequencyCount, req.ReminderTime, req.GoalID, habitID, userID)
	
	if err != nil || res.RowsAffected() == 0 {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not update habit: " + err.Error()})
		return
	}
	
	c.JSON(http.StatusOK, gin.H{"updated": true})
}

type reorderReq struct {
	IDs []string `json:"ids" binding:"required"`
}

func (h *Handler) Reorder(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	var req reorderReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ids are required"})
		return
	}

	tx, err := h.db.Begin(c)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not reorder habits"})
		return
	}
	defer tx.Rollback(c)

	for i, id := range req.IDs {
		_, err := tx.Exec(c, `update habits set position = $1 where id = $2 and user_id = $3`, i, id, userID)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "could not reorder habits"})
			return
		}
	}
	if err := tx.Commit(c); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not commit transaction"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"reordered": true})
}
