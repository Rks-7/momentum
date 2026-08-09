package tasks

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

// List returns every task for the user (the frontend groups by
// task_date client-side, same as the original prototype's calendar view).
func (r *Repo) List(ctx context.Context, userID string) ([]TaskDTO, error) {
	rows, err := r.db.Query(ctx, `
		select id, task_date::text, title, priority, done, sort_order
		from tasks where user_id = $1 order by task_date asc, sort_order asc
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []TaskDTO
	for rows.Next() {
		var t TaskDTO
		if err := rows.Scan(&t.ID, &t.TaskDate, &t.Title, &t.Priority, &t.Done, &t.SortOrder); err != nil {
			continue
		}
		out = append(out, t)
	}
	if out == nil {
		out = []TaskDTO{}
	}
	return out, nil
}

func (r *Repo) Create(ctx context.Context, userID string, in TaskInput) (string, error) {
	var nextOrder int
	_ = r.db.QueryRow(ctx, `
		select coalesce(max(sort_order) + 1, 0) from tasks where user_id = $1 and task_date = $2
	`, userID, in.TaskDate).Scan(&nextOrder)

	var id string
	err := r.db.QueryRow(ctx, `
		insert into tasks (user_id, task_date, title, priority, sort_order)
		values ($1, $2, $3, $4, $5) returning id
	`, userID, in.TaskDate, in.Title, in.Priority, nextOrder).Scan(&id)
	return id, err
}

func (r *Repo) ToggleDone(ctx context.Context, userID, taskID string) error {
	_, err := r.db.Exec(ctx, `
		update tasks set done = not done where id = $1 and user_id = $2
	`, taskID, userID)
	return err
}

func (r *Repo) Delete(ctx context.Context, userID, taskID string) error {
	_, err := r.db.Exec(ctx, `delete from tasks where id = $1 and user_id = $2`, taskID, userID)
	return err
}

// Reorder persists a new sort_order for every task in a given day, based
// on the order of IDs the frontend sends after a drag-and-drop reorder.
func (r *Repo) Reorder(ctx context.Context, userID string, in ReorderInput) error {
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	for i, id := range in.TaskIDs {
		if _, err := tx.Exec(ctx, `
			update tasks set sort_order = $1 where id = $2 and user_id = $3 and task_date = $4
		`, i, id, userID, in.TaskDate); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}
