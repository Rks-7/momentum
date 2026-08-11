package dashboard

import (
	"log"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
	"momentum-backend/internal/middleware"
)

type Handler struct {
	db *pgxpool.Pool
}

func NewHandler(db *pgxpool.Pool) *Handler {
	return &Handler{db: db}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	rg.GET("/dashboard", h.Get)
}

type Trend struct {
	Current  int `json:"current"`
	Previous int `json:"previous"`
}

type Activity struct {
	Type      string    `json:"type"` // "habit", "workout", "milestone"
	Title     string    `json:"title"`
	Timestamp time.Time `json:"timestamp"`
}

type HeatmapEntry struct {
	Date  string `json:"date"`
	Count int    `json:"count"`
}

type Summary struct {
	DisplayName        string         `json:"display_name"`
	HabitsTotal        int            `json:"habits_total"`
	LongestHabitStreak int            `json:"longest_habit_streak"`
	HabitsDone         Trend          `json:"habits_done"`
	Workouts           Trend          `json:"workouts"`
	Minutes            Trend          `json:"minutes"`
	GoalsOnTrack       int            `json:"goals_on_track"`
	GoalsCompleted     Trend          `json:"goals_completed"`
	TasksDue           int            `json:"tasks_due"`
	TasksDone          Trend          `json:"tasks_done"`
	Level              int            `json:"level"`
	XP                 int            `json:"xp"`
	XPToNext           int            `json:"xp_to_next"`
	BadgesUnlocked     Trend          `json:"badges_unlocked"`
	Activities         []Activity     `json:"activities"`
	Heatmap            []HeatmapEntry `json:"heatmap"`
	Quote              string         `json:"quote"`
	Range              string         `json:"range"`
}

var quotes = []string{
	"The secret of getting ahead is getting started.",
	"It does not matter how slowly you go as long as you do not stop.",
	"Success is the sum of small efforts, repeated day in and day out.",
	"Don't watch the clock; do what it does. Keep going.",
	"The only bad workout is the one that didn't happen.",
	"You are what you do, not what you say you'll do.",
	"Believe you can and you're halfway there.",
	"Focus on the step in front of you, not the whole staircase.",
	"Small daily improvements over time lead to stunning results.",
	"Discipline is choosing between what you want now and what you want most.",
}

func (h *Handler) Get(c *gin.Context) {
	log.Println("[dashboard-flow] [Get] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	rangeParam := c.Query("range")
	if rangeParam == "" {
		rangeParam = "week"
	}
	log.Printf("[dashboard-flow] [Get] 2. Generating dashboard for user: %s with range: %s", userID, rangeParam)

	now := time.Now().UTC()
	var currentStart, currentEnd, previousStart, previousEnd time.Time
	
	currentEnd = now
	
	switch rangeParam {
	case "today":
		currentStart = time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
		previousEnd = currentStart
		previousStart = currentStart.AddDate(0, 0, -1)
	case "month":
		currentStart = time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
		previousEnd = currentStart
		previousStart = currentStart.AddDate(0, -1, 0)
	default: // week
		offset := int(time.Monday - now.Weekday())
		if offset > 0 {
			offset = -6
		}
		currentStart = time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC).AddDate(0, 0, offset)
		previousEnd = currentStart
		previousStart = currentStart.AddDate(0, 0, -7)
	}

	log.Println("[dashboard-flow] [Get] 3. Fetching basic user stats")
	var s Summary
	s.Range = rangeParam

	_ = h.db.QueryRow(c, `select coalesce(display_name, '') from users where id = $1`, userID).Scan(&s.DisplayName)

	_ = h.db.QueryRow(c, `select count(*) from habits where user_id = $1`, userID).Scan(&s.HabitsTotal)
	_ = h.db.QueryRow(c, `select coalesce(max(streak), 0) from habits where user_id = $1`, userID).Scan(&s.LongestHabitStreak)

	log.Println("[dashboard-flow] [Get] 4. Fetching habit and workout trends")
	_ = h.db.QueryRow(c, `
		select count(*) from habit_completions hc join habits h on h.id = hc.habit_id
		where h.user_id = $1 and hc.completed_on >= $2::date and hc.completed_on <= $3::date
	`, userID, currentStart.Format("2006-01-02"), currentEnd.Format("2006-01-02")).Scan(&s.HabitsDone.Current)
	_ = h.db.QueryRow(c, `
		select count(*) from habit_completions hc join habits h on h.id = hc.habit_id
		where h.user_id = $1 and hc.completed_on >= $2::date and hc.completed_on < $3::date
	`, userID, previousStart.Format("2006-01-02"), previousEnd.Format("2006-01-02")).Scan(&s.HabitsDone.Previous)

	_ = h.db.QueryRow(c, `
		select count(*), coalesce(sum(duration_min), 0) from workouts 
		where user_id = $1 and performed_at >= $2 and performed_at <= $3
	`, userID, currentStart, currentEnd).Scan(&s.Workouts.Current, &s.Minutes.Current)
	_ = h.db.QueryRow(c, `
		select count(*), coalesce(sum(duration_min), 0) from workouts 
		where user_id = $1 and performed_at >= $2 and performed_at < $3
	`, userID, previousStart, previousEnd).Scan(&s.Workouts.Previous, &s.Minutes.Previous)

	log.Println("[dashboard-flow] [Get] 5. Fetching goal and task trends")

	_ = h.db.QueryRow(c, `
		select count(*) from goals g where user_id = $1 and (select count(*) from goal_milestones where goal_id = g.id) = (select count(*) from goal_milestones where goal_id = g.id and done) and (select count(*) from goal_milestones where goal_id = g.id) > 0
		and updated_at >= $2 and updated_at <= $3
	`, userID, currentStart, currentEnd).Scan(&s.GoalsCompleted.Current)
	
	_ = h.db.QueryRow(c, `
		select count(*) from goals g where user_id = $1 and (select count(*) from goal_milestones where goal_id = g.id) = (select count(*) from goal_milestones where goal_id = g.id and done) and (select count(*) from goal_milestones where goal_id = g.id) > 0
		and updated_at >= $2 and updated_at < $3
	`, userID, previousStart, previousEnd).Scan(&s.GoalsCompleted.Previous)
	
	_ = h.db.QueryRow(c, `
		select count(*) filter (where done_count < total_count)
		from (
			select g.id, count(m.id) as total_count, count(m.id) filter (where m.done) as done_count
			from goals g left join goal_milestones m on m.goal_id = g.id
			where g.user_id = $1 group by g.id
		) goal_progress
	`, userID).Scan(&s.GoalsOnTrack)

	_ = h.db.QueryRow(c, `select count(*) from tasks where user_id = $1 and task_date >= $2::date and task_date <= $3::date`, userID, currentStart.Format("2006-01-02"), currentEnd.Format("2006-01-02")).Scan(&s.TasksDue)
	_ = h.db.QueryRow(c, `select count(*) from tasks where user_id = $1 and task_date >= $2::date and task_date <= $3::date and done`, userID, currentStart.Format("2006-01-02"), currentEnd.Format("2006-01-02")).Scan(&s.TasksDone.Current)
	_ = h.db.QueryRow(c, `select count(*) from tasks where user_id = $1 and task_date >= $2::date and task_date < $3::date and done`, userID, previousStart.Format("2006-01-02"), previousEnd.Format("2006-01-02")).Scan(&s.TasksDone.Previous)

	_ = h.db.QueryRow(c, `select count(*) from user_badges where user_id = $1 and unlocked_at >= $2 and unlocked_at <= $3`, userID, currentStart, currentEnd).Scan(&s.BadgesUnlocked.Current)
	_ = h.db.QueryRow(c, `select count(*) from user_badges where user_id = $1 and unlocked_at >= $2 and unlocked_at < $3`, userID, previousStart, previousEnd).Scan(&s.BadgesUnlocked.Previous)

	log.Println("[dashboard-flow] [Get] 6. Fetching level and XP")
	_, _ = h.db.Exec(c, `insert into user_stats (user_id) values ($1) on conflict (user_id) do nothing`, userID)
	_ = h.db.QueryRow(c, `select level, xp, xp_to_next from user_stats where user_id = $1`, userID).Scan(&s.Level, &s.XP, &s.XPToNext)

	log.Println("[dashboard-flow] [Get] 7. Fetching activity heatmap and timeline")
	// Heatmap: last 6 months
	sixMonthsAgo := now.AddDate(0, -6, 0).Format("2006-01-02")
	rows, _ := h.db.Query(c, `
		select to_char(hc.completed_on, 'YYYY-MM-DD'), count(*) 
		from habit_completions hc join habits h on h.id = hc.habit_id 
		where h.user_id = $1 and hc.completed_on >= $2::date
		group by hc.completed_on order by hc.completed_on
	`, userID, sixMonthsAgo)
	if rows != nil {
		for rows.Next() {
			var date string
			var count int
			if err := rows.Scan(&date, &count); err == nil {
				s.Heatmap = append(s.Heatmap, HeatmapEntry{Date: date, Count: count})
			}
		}
		rows.Close()
	}

	// Activity Timeline
	rows2, _ := h.db.Query(c, `
		select * from (
			select 'habit' as type, h.name as title, hc.created_at as timestamp 
			from habit_completions hc join habits h on h.id = hc.habit_id where h.user_id = $1
			UNION ALL
			select 'workout' as type, name as title, performed_at as timestamp 
			from workouts where user_id = $1
			UNION ALL
			select 'milestone' as type, m.title as title, m.updated_at as timestamp 
			from goal_milestones m join goals g on g.id = m.goal_id where g.user_id = $1 and m.done = true
		) activities order by timestamp desc limit 10
	`, userID)
	if rows2 != nil {
		for rows2.Next() {
			var act Activity
			if err := rows2.Scan(&act.Type, &act.Title, &act.Timestamp); err == nil {
				s.Activities = append(s.Activities, act)
			}
		}
		rows2.Close()
	}

	s.Quote = quotes[now.YearDay()%len(quotes)]

	log.Println("[dashboard-flow] [Get] 8. Success! Returning dashboard payload")
	c.JSON(http.StatusOK, s)
}
