package achievements

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"
)

type Repo struct {
	db *pgxpool.Pool
}

func NewRepo(db *pgxpool.Pool) *Repo {
	return &Repo{db: db}
}

// ensureStats lazily creates a level-1 stats row the first time a user
// earns XP or looks at their achievements — avoids needing a signup-time hook.
func (r *Repo) ensureStats(ctx context.Context, userID string) error {
	_, err := r.db.Exec(ctx, `
		insert into user_stats (user_id) values ($1) on conflict (user_id) do nothing
	`, userID)
	return err
}

func (r *Repo) GetStats(ctx context.Context, userID string) (StatsDTO, error) {
	if err := r.ensureStats(ctx, userID); err != nil {
		return StatsDTO{}, err
	}

	var s StatsDTO
	err := r.db.QueryRow(ctx, `
		select level, xp, xp_to_next from user_stats where user_id = $1
	`, userID).Scan(&s.Level, &s.XP, &s.XPToNext)
	if err != nil {
		return StatsDTO{}, err
	}

	rows, err := r.db.Query(ctx, `
		select b.id, b.name, b.sigil, b.tier, (ub.user_id is not null) as unlocked
		from badges b
		left join user_badges ub on ub.badge_id = b.id and ub.user_id = $1
		order by b.tier, b.name
	`, userID)
	if err != nil {
		return StatsDTO{}, err
	}
	defer rows.Close()

	for rows.Next() {
		var b BadgeDTO
		if err := rows.Scan(&b.ID, &b.Name, &b.Sigil, &b.Tier, &b.Unlocked); err != nil {
			continue
		}
		s.Badges = append(s.Badges, b)
	}
	if s.Badges == nil {
		s.Badges = []BadgeDTO{}
	}
	return s, nil
}

// LevelUp is the manual "Simulate level up" trigger the frontend button
// calls — separate from, and in addition to, the automatic leveling that
// AwardXP performs when real XP crosses the threshold.
func (r *Repo) LevelUp(ctx context.Context, userID string) (StatsDTO, error) {
	if err := r.ensureStats(ctx, userID); err != nil {
		return StatsDTO{}, err
	}
	_, err := r.db.Exec(ctx, `
		update user_stats
		set level = level + 1,
		    xp = 0,
		    xp_to_next = round(xp_to_next * 1.25)
		where user_id = $1
	`, userID)
	if err != nil {
		return StatsDTO{}, err
	}
	return r.GetStats(ctx, userID)
}

func (r *Repo) UnlockBadge(ctx context.Context, userID, badgeID string) (*BadgeDTO, error) {
	tag, err := r.db.Exec(ctx, `
		insert into user_badges (user_id, badge_id) values ($1, $2)
		on conflict (user_id, badge_id) do nothing
	`, userID, badgeID)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() == 0 {
		return nil, nil // already had this badge
	}
	// Fetch the badge details to return to the caller
	var b BadgeDTO
	err = r.db.QueryRow(ctx, `select id, name, sigil, tier from badges where id = $1`, badgeID).
		Scan(&b.ID, &b.Name, &b.Sigil, &b.Tier)
	if err != nil {
		return nil, err
	}
	b.Unlocked = true
	return &b, nil
}

// ---------- real XP awarding ----------

// applyXP is the pure leveling arithmetic, factored out of AwardXP so it
// can be unit-tested without a database. It rolls over as many levels as
// a single XP award crosses (rare, but possible with a large bonus).
func applyXP(level, xp, xpToNext, amount int) (newLevel, newXP, newXPToNext int, leveledUp bool) {
	newLevel, newXP, newXPToNext = level, xp+amount, xpToNext
	for newXP >= newXPToNext {
		newXP -= newXPToNext
		newLevel++
		newXPToNext = int(float64(newXPToNext) * 1.25)
		leveledUp = true
	}
	return
}

// AwardXP is the single entry point every other module calls after a
// real action worth rewarding (completing a habit, hitting a goal
// milestone, logging a workout, finishing a task). It handles the
// level-up math itself, including rolling over multiple levels if a
// single award is large enough to cross more than one threshold, and
// reports back whether a level-up happened so the caller can surface it.
func (r *Repo) AwardXP(ctx context.Context, userID string, amount int) (StatsDTO, bool, error) {
	if amount <= 0 {
		stats, err := r.GetStats(ctx, userID)
		return stats, false, err
	}
	if err := r.ensureStats(ctx, userID); err != nil {
		return StatsDTO{}, false, err
	}

	var level, xp, xpToNext int
	if err := r.db.QueryRow(ctx, `
		select level, xp, xp_to_next from user_stats where user_id = $1 for update
	`, userID).Scan(&level, &xp, &xpToNext); err != nil {
		return StatsDTO{}, false, err
	}

	newLevel, newXP, newXPToNext, leveledUp := applyXP(level, xp, xpToNext, amount)

	if _, err := r.db.Exec(ctx, `
		update user_stats set level = $1, xp = $2, xp_to_next = $3 where user_id = $4
	`, newLevel, newXP, newXPToNext, userID); err != nil {
		return StatsDTO{}, false, err
	}

	stats, err := r.GetStats(ctx, userID)
	return stats, leveledUp, err
}

// ---------- badge-condition checks ----------
// These live here (rather than in each module's own repo) because badge
// state is owned by this package, and the conditions are simple enough
// that a direct cross-table query is clearer than round-tripping through
// three other repos. All are safe to call unconditionally after the
// relevant event — UnlockBadge is idempotent.

// tryUnlock is a helper that attempts to unlock a badge and appends
// it to the list if it was newly unlocked.
func (r *Repo) tryUnlock(ctx context.Context, userID, badgeID string, out *[]BadgeDTO) {
	b, err := r.UnlockBadge(ctx, userID, badgeID)
	if err == nil && b != nil {
		*out = append(*out, *b)
	}
}

// CheckHabitBadges runs after any habit is marked done for today.
func (r *Repo) CheckHabitBadges(ctx context.Context, userID string) []BadgeDTO {
	var unlocked []BadgeDTO

	// Original badges
	var anyCompletion bool
	if err := r.db.QueryRow(ctx, `
		select exists(
			select 1 from habit_completions hc
			join habits h on h.id = hc.habit_id
			where h.user_id = $1
		)
	`, userID).Scan(&anyCompletion); err == nil && anyCompletion {
		r.tryUnlock(ctx, userID, "first_step", &unlocked)
	}

	var hasWeekStreak, hasMindfulStreak, hasReadingStreak bool
	_ = r.db.QueryRow(ctx, `select exists(select 1 from habits where user_id = $1 and streak >= 7)`, userID).Scan(&hasWeekStreak)
	_ = r.db.QueryRow(ctx, `select exists(select 1 from habits where user_id = $1 and category = 'mindfulness' and streak >= 21)`, userID).Scan(&hasMindfulStreak)
	_ = r.db.QueryRow(ctx, `select exists(select 1 from habits where user_id = $1 and category = 'reading' and streak >= 10)`, userID).Scan(&hasReadingStreak)

	if hasWeekStreak {
		r.tryUnlock(ctx, userID, "consistency_1", &unlocked)
	}
	if hasMindfulStreak {
		r.tryUnlock(ctx, userID, "zen_master", &unlocked)
	}
	if hasReadingStreak {
		r.tryUnlock(ctx, userID, "bookworm", &unlocked)
	}

	var perfectDay bool
	_ = r.db.QueryRow(ctx, `
		select
			(select count(*) from habits where user_id = $1) > 0
			and (select count(*) from habits where user_id = $1) = (
				select count(*) from habit_completions hc
				join habits h on h.id = hc.habit_id
				where h.user_id = $1 and hc.completed_on = current_date
			)
	`, userID).Scan(&perfectDay)
	if perfectDay {
		r.tryUnlock(ctx, userID, "perfect_week", &unlocked)
		// SL: Daily Quest Complete — all habits done for the day
		r.tryUnlock(ctx, userID, "sl_daily_quest", &unlocked)
	}

	// Solo Leveling streak badges — check the user's max streak
	var maxStreak int
	_ = r.db.QueryRow(ctx, `select coalesce(max(streak), 0) from habits where user_id = $1`, userID).Scan(&maxStreak)

	slStreakBadges := []struct {
		threshold int
		badgeID   string
	}{
		{1, "sl_rookie"},
		{7, "sl_e_rank"},
		{14, "sl_d_rank"},
		{30, "sl_c_rank"},
		{60, "sl_b_rank"},
		{90, "sl_a_rank"},
		{180, "sl_s_rank"},
		{365, "sl_shadow_monarch"},
	}

	for _, sb := range slStreakBadges {
		if maxStreak >= sb.threshold {
			r.tryUnlock(ctx, userID, sb.badgeID, &unlocked)
		}
	}

	return unlocked
}

// CheckWorkoutBadges runs after a workout is logged (manually or via CSV
// import — for import, call once per session).
func (r *Repo) CheckWorkoutBadges(ctx context.Context, userID string, performedHour int) []BadgeDTO {
	var unlocked []BadgeDTO

	if performedHour < 7 {
		r.tryUnlock(ctx, userID, "early_bird", &unlocked)
	}
	if performedHour >= 22 {
		r.tryUnlock(ctx, userID, "night_owl", &unlocked)
	}

	var workoutCount int
	_ = r.db.QueryRow(ctx, `select count(*) from workouts where user_id = $1`, userID).Scan(&workoutCount)
	if workoutCount >= 10 {
		r.tryUnlock(ctx, userID, "iron_will", &unlocked)
		// SL: Shadow Soldier — 10 workouts
		r.tryUnlock(ctx, userID, "sl_shadow_soldier", &unlocked)
	}
	if workoutCount >= 30 {
		// SL: Beru's Loyalty — 30 workouts
		r.tryUnlock(ctx, userID, "sl_berus_loyalty", &unlocked)
	}

	return unlocked
}

// CheckTaskBadges runs after a task is completed.
func (r *Repo) CheckTaskBadges(ctx context.Context, userID string) []BadgeDTO {
	var unlocked []BadgeDTO

	var doneCount int
	_ = r.db.QueryRow(ctx, `select count(*) from tasks where user_id = $1 and done`, userID).Scan(&doneCount)
	if doneCount >= 50 {
		// SL: Igris' Discipline — 50 tasks completed
		r.tryUnlock(ctx, userID, "sl_igris_discipline", &unlocked)
	}

	return unlocked
}

// CheckGoalBadges runs after a goal milestone is toggled.
func (r *Repo) CheckGoalBadges(ctx context.Context, userID string) []BadgeDTO {
	var unlocked []BadgeDTO

	var completedGoals int
	_ = r.db.QueryRow(ctx, `
		select count(*) from goals g
		where g.user_id = $1
		  and (select count(*) from goal_milestones where goal_id = g.id) > 0
		  and (select count(*) from goal_milestones where goal_id = g.id and done) = (select count(*) from goal_milestones where goal_id = g.id)
	`, userID).Scan(&completedGoals)
	if completedGoals >= 10 {
		// SL: Dragon Slayer — 10 goals completed
		r.tryUnlock(ctx, userID, "sl_dragon_slayer", &unlocked)
	}

	return unlocked
}

// CheckLevelBadges runs after XP is awarded and a level-up occurs.
func (r *Repo) CheckLevelBadges(ctx context.Context, userID string) []BadgeDTO {
	var unlocked []BadgeDTO

	var level int
	_ = r.db.QueryRow(ctx, `select level from user_stats where user_id = $1`, userID).Scan(&level)

	if level >= 10 {
		r.tryUnlock(ctx, userID, "sl_monarchs_successor", &unlocked)
	}
	if level >= 50 {
		r.tryUnlock(ctx, userID, "sl_ashborns_heir", &unlocked)
	}

	return unlocked
}

