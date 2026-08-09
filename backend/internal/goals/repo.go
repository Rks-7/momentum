package goals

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

func (r *Repo) List(ctx context.Context, userID string) ([]GoalDTO, error) {
	rows, err := r.db.Query(ctx, `
		select id, title, category, coalesce(deadline, '') from goals
		where user_id = $1 order by created_at asc
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var goals []GoalDTO
	for rows.Next() {
		var g GoalDTO
		if err := rows.Scan(&g.ID, &g.Title, &g.Category, &g.Deadline); err != nil {
			continue
		}
		goals = append(goals, g)
	}

	for i := range goals {
		ms, err := r.listMilestones(ctx, goals[i].ID)
		if err == nil {
			goals[i].Milestones = ms
		}
		
		habits, err := r.listLinkedHabits(ctx, goals[i].ID)
		if err == nil {
			goals[i].LinkedHabits = habits
		} else {
			goals[i].LinkedHabits = []LinkedHabitDTO{}
		}
	}
	if goals == nil {
		goals = []GoalDTO{}
	}
	return goals, nil
}

func (r *Repo) listMilestones(ctx context.Context, goalID string) ([]MilestoneDTO, error) {
	rows, err := r.db.Query(ctx, `
		select id, label, done from goal_milestones where goal_id = $1 order by sort_order asc
	`, goalID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var ms []MilestoneDTO
	for rows.Next() {
		var m MilestoneDTO
		if err := rows.Scan(&m.ID, &m.Label, &m.Done); err != nil {
			continue
		}
		ms = append(ms, m)
	}
	if ms == nil {
		ms = []MilestoneDTO{}
	}
	return ms, nil
}

func (r *Repo) listLinkedHabits(ctx context.Context, goalID string) ([]LinkedHabitDTO, error) {
	rows, err := r.db.Query(ctx, `
		select id, name, streak, 
		  exists(select 1 from habit_completions where habit_id = habits.id and completed_on = current_date) as done_today,
		  (select count(*) from habit_completions where habit_id = habits.id and completed_on >= current_date - interval '30 days') || '/30 days' as consistency_rate
		from habits where goal_id = $1 order by created_at asc
	`, goalID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var habits []LinkedHabitDTO
	for rows.Next() {
		var h LinkedHabitDTO
		if err := rows.Scan(&h.ID, &h.Name, &h.Streak, &h.DoneToday, &h.ConsistencyRate); err != nil {
			continue
		}
		habits = append(habits, h)
	}
	
	return habits, nil
}

func (r *Repo) Create(ctx context.Context, userID string, in GoalInput) (string, error) {
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return "", err
	}
	defer tx.Rollback(ctx)

	var goalID string
	err = tx.QueryRow(ctx, `
		insert into goals (user_id, title, category, deadline) values ($1, $2, $3, nullif($4, ''))
		returning id
	`, userID, in.Title, in.Category, in.Deadline).Scan(&goalID)
	if err != nil {
		return "", err
	}

	for i, m := range in.Milestones {
		if _, err := tx.Exec(ctx, `
			insert into goal_milestones (goal_id, label, sort_order) values ($1, $2, $3)
		`, goalID, m.Label, i); err != nil {
			return "", err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return "", err
	}
	return goalID, nil
}

func (r *Repo) ToggleMilestone(ctx context.Context, userID, goalID, milestoneID string) error {
	_, err := r.db.Exec(ctx, `
		update goal_milestones set done = not done
		where id = $1 and goal_id = $2
		and goal_id in (select id from goals where id = $2 and user_id = $3)
	`, milestoneID, goalID, userID)
	return err
}

func (r *Repo) Delete(ctx context.Context, userID, goalID string) error {
	_, err := r.db.Exec(ctx, `delete from goals where id = $1 and user_id = $2`, goalID, userID)
	return err
}
