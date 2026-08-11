package report

import (
	"fmt"
	"log"
	"math"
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
	rg.GET("/report", h.Get)
}

type Trend struct {
	Current  int `json:"current"`
	Previous int `json:"previous"`
}

type HabitDetail struct {
	Name        string `json:"name"`
	Category    string `json:"category"`
	Completions int    `json:"completions"`
	Streak      int    `json:"streak"`
}

type WorkoutDetail struct {
	Type      string `json:"type"`
	Count     int    `json:"count"`
	TotalMins int    `json:"total_mins"`
}

type GoalMilestone struct {
	Label string `json:"label"`
	Done  bool   `json:"done"`
}

type GoalHabit struct {
	Name            string `json:"name"`
	Streak          int    `json:"streak"`
	DoneToday       bool   `json:"done_today"`
	ConsistencyRate string `json:"consistency_rate"`
}

type GoalDetail struct {
	ID         string          `json:"id"`
	Title      string          `json:"title"`
	Category   string          `json:"category"`
	Total      int             `json:"total_milestones"`
	Done       int             `json:"done_milestones"`
	Milestones []GoalMilestone `json:"milestones"`
	Habits     []GoalHabit     `json:"linked_habits"`
}

type BadgeDetail struct {
	Name  string `json:"name"`
	Sigil string `json:"sigil"`
	Tier  string `json:"tier"`
}

type HeatmapEntry struct {
	Date  string `json:"date"`
	Count int    `json:"count"`
}

type DailyStat struct {
	Date   string `json:"date"`
	Habits int    `json:"habits"`
	Volume int    `json:"volume"`
}

type Report struct {
	DisplayName string `json:"display_name"`
	RangeType   string `json:"range_type"` // "week" or "month"
	PeriodStart string `json:"period_start"`
	PeriodEnd   string `json:"period_end"`
	GeneratedAt string `json:"generated_at"`

	// Summary stats with trends
	HabitsTotal        int   `json:"habits_total"`
	LongestHabitStreak int   `json:"longest_habit_streak"`
	HabitsDone         Trend `json:"habits_done"`
	Workouts           Trend `json:"workouts"`
	Minutes            Trend `json:"minutes"`
	Volume             Trend `json:"volume"`
	GoalsCompleted     Trend `json:"goals_completed"`
	GoalsOnTrack       int   `json:"goals_on_track"`
	TasksDue           int   `json:"tasks_due"`
	TasksDone          Trend `json:"tasks_done"`
	BadgesUnlocked     Trend `json:"badges_unlocked"`
	Level              int   `json:"level"`
	XP                 int   `json:"xp"`
	XPToNext           int   `json:"xp_to_next"`

	// Consistency score: % of days in the period with at least one completion
	ConsistencyScore int `json:"consistency_score"`
	ActiveDays       int `json:"active_days"`
	TotalDays        int `json:"total_days"`

	// Breakdowns
	Habits           []HabitDetail   `json:"habits"`
	WorkoutBreakdown []WorkoutDetail `json:"workout_breakdown"`
	Goals            []GoalDetail    `json:"goals"`
	NewBadges        []BadgeDetail   `json:"new_badges"`
	Heatmap          []HeatmapEntry  `json:"heatmap"`
	DailyStats       []DailyStat     `json:"daily_stats"`

	// Auto-generated insights
	Insights []string `json:"insights"`
}

func (h *Handler) Get(c *gin.Context) {
	log.Println("[report-flow] [Get] 1. API endpoint hit")
	userID := c.GetString(middleware.UserIDKey)
	rangeParam := c.Query("range")
	if rangeParam == "" {
		rangeParam = "week"
	}
	log.Printf("[report-flow] [Get] 2. Generating report for user: %s with range: %s", userID, rangeParam)

	now := time.Now().UTC()
	var currentStart, currentEnd, previousStart, previousEnd time.Time

	switch rangeParam {
	case "month":
		currentStart = time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
		currentEnd = now
		previousEnd = currentStart
		previousStart = currentStart.AddDate(0, -1, 0)
	default: // week
		rangeParam = "week"
		offset := int(time.Monday - now.Weekday())
		if offset > 0 {
			offset = -6
		}
		currentStart = time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC).AddDate(0, 0, offset)
		currentEnd = now
		previousEnd = currentStart
		previousStart = currentStart.AddDate(0, 0, -7)
	}

	var r Report
	r.RangeType = rangeParam
	r.PeriodStart = currentStart.Format("2006-01-02")
	r.PeriodEnd = currentEnd.Format("2006-01-02")
	r.GeneratedAt = now.Format(time.RFC3339)

	log.Println("[report-flow] [Get] 3. Fetching display name and basic summary stats")
	_ = h.db.QueryRow(c, `select coalesce(display_name, '') from users where id = $1`, userID).Scan(&r.DisplayName)

	// ---- Summary Stats ----
	_ = h.db.QueryRow(c, `select count(*) from habits where user_id = $1`, userID).Scan(&r.HabitsTotal)
	_ = h.db.QueryRow(c, `select coalesce(max(streak), 0) from habits where user_id = $1`, userID).Scan(&r.LongestHabitStreak)

	log.Println("[report-flow] [Get] 4. Fetching habit and workout trends")

	csf := currentStart.Format("2006-01-02")
	cef := currentEnd.Format("2006-01-02")
	psf := previousStart.Format("2006-01-02")
	pef := previousEnd.Format("2006-01-02")

	_ = h.db.QueryRow(c, `select count(*) from habit_completions hc join habits h on h.id = hc.habit_id where h.user_id = $1 and hc.completed_on >= $2::date and hc.completed_on <= $3::date`, userID, csf, cef).Scan(&r.HabitsDone.Current)
	_ = h.db.QueryRow(c, `select count(*) from habit_completions hc join habits h on h.id = hc.habit_id where h.user_id = $1 and hc.completed_on >= $2::date and hc.completed_on < $3::date`, userID, psf, pef).Scan(&r.HabitsDone.Previous)

	_ = h.db.QueryRow(c, `select count(*), coalesce(sum(duration_min), 0) from workouts where user_id = $1 and performed_at >= $2 and performed_at <= $3`, userID, currentStart, currentEnd).Scan(&r.Workouts.Current, &r.Minutes.Current)
	_ = h.db.QueryRow(c, `select count(*), coalesce(sum(duration_min), 0) from workouts where user_id = $1 and performed_at >= $2 and performed_at < $3`, userID, previousStart, previousEnd).Scan(&r.Workouts.Previous, &r.Minutes.Previous)

	// Calculate total volume (weight * reps) for the current and previous period
	_ = h.db.QueryRow(c, `
		select coalesce(sum(s.weight * s.reps), 0)
		from workout_sets s
		join workout_exercises e on e.id = s.workout_exercise_id
		join workouts w on w.id = e.workout_id
		where w.user_id = $1 and w.performed_at >= $2 and w.performed_at <= $3
	`, userID, currentStart, currentEnd).Scan(&r.Volume.Current)
	
	_ = h.db.QueryRow(c, `
		select coalesce(sum(s.weight * s.reps), 0)
		from workout_sets s
		join workout_exercises e on e.id = s.workout_exercise_id
		join workouts w on w.id = e.workout_id
		where w.user_id = $1 and w.performed_at >= $2 and w.performed_at < $3
	`, userID, previousStart, previousEnd).Scan(&r.Volume.Previous)

	log.Println("[report-flow] [Get] 5. Fetching goal and task trends")

	_ = h.db.QueryRow(c, `select count(*) from goals g where user_id = $1 and (select count(*) from goal_milestones where goal_id = g.id) = (select count(*) from goal_milestones where goal_id = g.id and done) and (select count(*) from goal_milestones where goal_id = g.id) > 0 and updated_at >= $2 and updated_at <= $3`, userID, currentStart, currentEnd).Scan(&r.GoalsCompleted.Current)
	_ = h.db.QueryRow(c, `select count(*) from goals g where user_id = $1 and (select count(*) from goal_milestones where goal_id = g.id) = (select count(*) from goal_milestones where goal_id = g.id and done) and (select count(*) from goal_milestones where goal_id = g.id) > 0 and updated_at >= $2 and updated_at < $3`, userID, previousStart, previousEnd).Scan(&r.GoalsCompleted.Previous)

	_ = h.db.QueryRow(c, `select count(*) filter (where done_count < total_count) from (select g.id, count(m.id) as total_count, count(m.id) filter (where m.done) as done_count from goals g left join goal_milestones m on m.goal_id = g.id where g.user_id = $1 group by g.id) gp`, userID).Scan(&r.GoalsOnTrack)

	_ = h.db.QueryRow(c, `select count(*) from tasks where user_id = $1 and task_date >= $2::date and task_date <= $3::date`, userID, csf, cef).Scan(&r.TasksDue)
	_ = h.db.QueryRow(c, `select count(*) from tasks where user_id = $1 and task_date >= $2::date and task_date <= $3::date and done`, userID, csf, cef).Scan(&r.TasksDone.Current)
	_ = h.db.QueryRow(c, `select count(*) from tasks where user_id = $1 and task_date >= $2::date and task_date < $3::date and done`, userID, psf, pef).Scan(&r.TasksDone.Previous)

	_ = h.db.QueryRow(c, `select count(*) from user_badges where user_id = $1 and unlocked_at >= $2 and unlocked_at <= $3`, userID, currentStart, currentEnd).Scan(&r.BadgesUnlocked.Current)
	_ = h.db.QueryRow(c, `select count(*) from user_badges where user_id = $1 and unlocked_at >= $2 and unlocked_at < $3`, userID, previousStart, previousEnd).Scan(&r.BadgesUnlocked.Previous)

	_, _ = h.db.Exec(c, `insert into user_stats (user_id) values ($1) on conflict (user_id) do nothing`, userID)
	_ = h.db.QueryRow(c, `select level, xp, xp_to_next from user_stats where user_id = $1`, userID).Scan(&r.Level, &r.XP, &r.XPToNext)

	log.Println("[report-flow] [Get] 6. Calculating consistency score")
	// ---- Consistency Score ----
	r.TotalDays = int(currentEnd.Sub(currentStart).Hours()/24) + 1
	_ = h.db.QueryRow(c, `
		select count(distinct hc.completed_on)
		from habit_completions hc join habits h on h.id = hc.habit_id
		where h.user_id = $1 and hc.completed_on >= $2::date and hc.completed_on <= $3::date
	`, userID, csf, cef).Scan(&r.ActiveDays)
	if r.TotalDays > 0 {
		r.ConsistencyScore = int(math.Round(float64(r.ActiveDays) / float64(r.TotalDays) * 100))
	}

	log.Println("[report-flow] [Get] 7. Fetching detailed habit breakdown")
	// ---- Habit Breakdown ----
	hrows, _ := h.db.Query(c, `
		select h.name, h.category, h.streak,
			(select count(*) from habit_completions hc where hc.habit_id = h.id and hc.completed_on >= $2::date and hc.completed_on <= $3::date)
		from habits h where h.user_id = $1 order by h.name
	`, userID, csf, cef)
	if hrows != nil {
		for hrows.Next() {
			var hd HabitDetail
			if err := hrows.Scan(&hd.Name, &hd.Category, &hd.Streak, &hd.Completions); err == nil {
				r.Habits = append(r.Habits, hd)
			}
		}
		hrows.Close()
	}
	if r.Habits == nil {
		r.Habits = []HabitDetail{}
	}

	// ---- Workout Breakdown ----
	wrows, _ := h.db.Query(c, `
		select type, count(*), coalesce(sum(duration_min), 0)
		from workouts where user_id = $1 and performed_at >= $2 and performed_at <= $3
		group by type order by count(*) desc
	`, userID, currentStart, currentEnd)
	if wrows != nil {
		for wrows.Next() {
			var wd WorkoutDetail
			if err := wrows.Scan(&wd.Type, &wd.Count, &wd.TotalMins); err == nil {
				r.WorkoutBreakdown = append(r.WorkoutBreakdown, wd)
			}
		}
		wrows.Close()
	}
	if r.WorkoutBreakdown == nil {
		r.WorkoutBreakdown = []WorkoutDetail{}
	}

	// ---- Goals ----
	grows, _ := h.db.Query(c, `
		select g.id, g.title, g.category,
			(select count(*) from goal_milestones where goal_id = g.id),
			(select count(*) from goal_milestones where goal_id = g.id and done)
		from goals g where g.user_id = $1 order by g.title
	`, userID)
	if grows != nil {
		for grows.Next() {
			var gd GoalDetail
			if err := grows.Scan(&gd.ID, &gd.Title, &gd.Category, &gd.Total, &gd.Done); err == nil {
				r.Goals = append(r.Goals, gd)
			}
		}
		grows.Close()
	}
	if r.Goals == nil {
		r.Goals = []GoalDetail{}
	}

	for i := range r.Goals {
		// Milestones
		mrows, _ := h.db.Query(c, `select label, done from goal_milestones where goal_id = $1 order by sort_order asc`, r.Goals[i].ID)
		if mrows != nil {
			var ms []GoalMilestone
			for mrows.Next() {
				var m GoalMilestone
				if err := mrows.Scan(&m.Label, &m.Done); err == nil {
					ms = append(ms, m)
				}
			}
			r.Goals[i].Milestones = ms
			mrows.Close()
		}

		// Habits
		hrows, _ := h.db.Query(c, `
			select name, streak, 
				exists(select 1 from habit_completions where habit_id = habits.id and completed_on = current_date) as done_today,
				(select count(*) from habit_completions where habit_id = habits.id and completed_on >= $2::date and completed_on <= $3::date) || '/' || $4 || ' days' as consistency_rate
			from habits where goal_id = $1 order by created_at asc
		`, r.Goals[i].ID, csf, cef, r.TotalDays)
		if hrows != nil {
			var hs []GoalHabit
			for hrows.Next() {
				var hb GoalHabit
				if err := hrows.Scan(&hb.Name, &hb.Streak, &hb.DoneToday, &hb.ConsistencyRate); err == nil {
					hs = append(hs, hb)
				}
			}
			r.Goals[i].Habits = hs
			hrows.Close()
		}
	}

	// ---- Badges unlocked this period ----
	brows, _ := h.db.Query(c, `
		select b.name, b.sigil, b.tier
		from user_badges ub join badges b on b.id = ub.badge_id
		where ub.user_id = $1 and ub.unlocked_at >= $2 and ub.unlocked_at <= $3
		order by ub.unlocked_at
	`, userID, currentStart, currentEnd)
	if brows != nil {
		for brows.Next() {
			var bd BadgeDetail
			if err := brows.Scan(&bd.Name, &bd.Sigil, &bd.Tier); err == nil {
				r.NewBadges = append(r.NewBadges, bd)
			}
		}
		brows.Close()
	}
	if r.NewBadges == nil {
		r.NewBadges = []BadgeDetail{}
	}

	// ---- Heatmap ----
	hmrows, _ := h.db.Query(c, `
		select to_char(hc.completed_on, 'YYYY-MM-DD'), count(*)
		from habit_completions hc join habits h on h.id = hc.habit_id
		where h.user_id = $1 and hc.completed_on >= $2::date and hc.completed_on <= $3::date
		group by hc.completed_on order by hc.completed_on
	`, userID, csf, cef)
	if hmrows != nil {
		for hmrows.Next() {
			var he HeatmapEntry
			if err := hmrows.Scan(&he.Date, &he.Count); err == nil {
				r.Heatmap = append(r.Heatmap, he)
			}
		}
		hmrows.Close()
	}
	if r.Heatmap == nil {
		r.Heatmap = []HeatmapEntry{}
	}

	// ---- Daily Stats for Charts ----
	// Initialize with all dates in range
	daysInPeriod := int(currentEnd.Sub(currentStart).Hours()/24) + 1
	var dailyStats []DailyStat
	for i := 0; i < daysInPeriod; i++ {
		dateStr := currentStart.AddDate(0, 0, i).Format("2006-01-02")
		dailyStats = append(dailyStats, DailyStat{Date: dateStr, Habits: 0, Volume: 0})
	}
	statMap := make(map[string]*DailyStat)
	for i := range dailyStats {
		statMap[dailyStats[i].Date] = &dailyStats[i]
	}

	// Fetch habit completions per day
	dhabits, _ := h.db.Query(c, `
		select to_char(hc.completed_on, 'YYYY-MM-DD'), count(*)
		from habit_completions hc join habits h on h.id = hc.habit_id
		where h.user_id = $1 and hc.completed_on >= $2::date and hc.completed_on <= $3::date
		group by hc.completed_on
	`, userID, csf, cef)
	if dhabits != nil {
		for dhabits.Next() {
			var dateStr string
			var count int
			if err := dhabits.Scan(&dateStr, &count); err == nil {
				if st, ok := statMap[dateStr]; ok {
					st.Habits = count
				}
			}
		}
		dhabits.Close()
	}

	// Fetch volume per day
	dvol, _ := h.db.Query(c, `
		select to_char(w.performed_at, 'YYYY-MM-DD'), coalesce(sum(s.weight * s.reps), 0)
		from workout_sets s
		join workout_exercises e on e.id = s.workout_exercise_id
		join workouts w on w.id = e.workout_id
		where w.user_id = $1 and w.performed_at >= $2 and w.performed_at <= $3
		group by to_char(w.performed_at, 'YYYY-MM-DD')
	`, userID, currentStart, currentEnd)
	if dvol != nil {
		for dvol.Next() {
			var dateStr string
			var vol int
			if err := dvol.Scan(&dateStr, &vol); err == nil {
				if st, ok := statMap[dateStr]; ok {
					st.Volume = vol
				}
			}
		}
		dvol.Close()
	}
	r.DailyStats = dailyStats

	// ---- Auto-generated Insights ----
	log.Println("[report-flow] [Get] 8. Generating personalized insights")
	r.Insights = generateInsights(r)

	log.Println("[report-flow] [Get] 9. Success! Returning report payload")
	c.JSON(http.StatusOK, r)
}

func generateInsights(r Report) []string {
	var insights []string
	periodLabel := "this week"
	if r.RangeType == "month" {
		periodLabel = "this month"
	}

	// Consistency
	if r.ConsistencyScore >= 80 {
		insights = append(insights, fmt.Sprintf("🔥 Outstanding consistency! You were active %d out of %d days (%d%%) %s.", r.ActiveDays, r.TotalDays, r.ConsistencyScore, periodLabel))
	} else if r.ConsistencyScore >= 50 {
		insights = append(insights, fmt.Sprintf("👍 Good effort — you were active %d out of %d days %s. Try to push for 80%%+ next period!", r.ActiveDays, r.TotalDays, periodLabel))
	} else if r.ActiveDays > 0 {
		insights = append(insights, fmt.Sprintf("📈 You were active %d out of %d days %s. Small steps lead to big results — keep building the streak!", r.ActiveDays, r.TotalDays, periodLabel))
	}

	// Habit trends
	if r.HabitsDone.Current > r.HabitsDone.Previous && r.HabitsDone.Previous > 0 {
		pct := ((r.HabitsDone.Current - r.HabitsDone.Previous) * 100) / r.HabitsDone.Previous
		insights = append(insights, fmt.Sprintf("✅ Habit completions are up %d%% compared to last period — great improvement!", pct))
	} else if r.HabitsDone.Current < r.HabitsDone.Previous && r.HabitsDone.Previous > 0 {
		insights = append(insights, "⚡ Habit completions dipped compared to last period. Consider setting reminders to stay on track.")
	}

	// Best habit
	if len(r.Habits) > 0 {
		best := r.Habits[0]
		for _, h := range r.Habits[1:] {
			if h.Completions > best.Completions {
				best = h
			}
		}
		if best.Completions > 0 {
			insights = append(insights, fmt.Sprintf("⭐ Your most consistent habit was \"%s\" with %d completions and a %d-day streak.", best.Name, best.Completions, best.Streak))
		}
	}

	// Workouts
	if r.Workouts.Current > r.Workouts.Previous && r.Workouts.Previous > 0 {
		insights = append(insights, fmt.Sprintf("💪 You logged %d workouts %s, up from %d last period. Keep pushing!", r.Workouts.Current, periodLabel, r.Workouts.Previous))
	} else if r.Workouts.Current > 0 {
		insights = append(insights, fmt.Sprintf("🏋️ You completed %d workouts totaling %d minutes %s.", r.Workouts.Current, r.Minutes.Current, periodLabel))
	}

	// Tasks
	if r.TasksDue > 0 {
		taskPct := (r.TasksDone.Current * 100) / r.TasksDue
		if taskPct >= 90 {
			insights = append(insights, fmt.Sprintf("🎯 Task completion rate: %d%% (%d/%d) — near-perfect execution!", taskPct, r.TasksDone.Current, r.TasksDue))
		} else if taskPct >= 50 {
			insights = append(insights, fmt.Sprintf("📋 You completed %d out of %d tasks (%d%%). Prioritizing fewer tasks can boost your completion rate.", r.TasksDone.Current, r.TasksDue, taskPct))
		}
	}

	// Badges
	if len(r.NewBadges) > 0 {
		insights = append(insights, fmt.Sprintf("🏆 You unlocked %d new badge(s) %s! Check the Achievements page to see your collection.", len(r.NewBadges), periodLabel))
	}

	if len(insights) == 0 {
		insights = append(insights, "Start tracking your habits, workouts, and goals to see personalized insights here!")
	}

	return insights
}
