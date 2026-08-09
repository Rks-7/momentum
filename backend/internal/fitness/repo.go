package fitness

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Repo struct {
	db *pgxpool.Pool
}

func NewRepo(db *pgxpool.Pool) *Repo {
	return &Repo{db: db}
}

func (r *Repo) ListWorkouts(ctx context.Context, userID string) ([]WorkoutDTO, error) {
	// Fetch workouts
	wrows, err := r.db.Query(ctx, `
		select id, type, coalesce(title, ''), duration_min, intensity, performed_at
		from workouts where user_id = $1 order by performed_at desc
	`, userID)
	if err != nil {
		return nil, err
	}
	defer wrows.Close()

	var workouts []WorkoutDTO
	var workoutIDs []string
	workoutMap := make(map[string]*WorkoutDTO)

	for wrows.Next() {
		var w WorkoutDTO
		if err := wrows.Scan(&w.ID, &w.Type, &w.Title, &w.DurationMin, &w.Intensity, &w.PerformedAt); err != nil {
			continue
		}
		w.Exercises = []ExerciseDTO{}
		workouts = append(workouts, w)
	}
	wrows.Close()

	if len(workouts) == 0 {
		return []WorkoutDTO{}, nil
	}

	for i := range workouts {
		workoutIDs = append(workoutIDs, workouts[i].ID)
		workoutMap[workouts[i].ID] = &workouts[i]
	}

	// Fetch exercises
	erows, err := r.db.Query(ctx, `
		select id, workout_id, name 
		from workout_exercises 
		where workout_id = any($1) 
		order by sort_order asc
	`, workoutIDs)
	if err != nil {
		return nil, err
	}
	defer erows.Close()

	var exerciseIDs []string
	exerciseMap := make(map[string]*ExerciseDTO)

	for erows.Next() {
		var id, workoutID, name string
		if err := erows.Scan(&id, &workoutID, &name); err != nil {
			continue
		}
		
		if w, ok := workoutMap[workoutID]; ok {
			e := ExerciseDTO{ID: id, Name: name, Sets: []SetDTO{}}
			w.Exercises = append(w.Exercises, e)
			// we need a pointer to the newly appended exercise to attach sets later
			exerciseMap[id] = &w.Exercises[len(w.Exercises)-1]
			exerciseIDs = append(exerciseIDs, id)
		}
	}
	erows.Close()

	// Fetch sets
	if len(exerciseIDs) > 0 {
		srows, err := r.db.Query(ctx, `
			select id, exercise_id, weight_kg, reps 
			from workout_sets 
			where exercise_id = any($1) 
			order by sort_order asc
		`, exerciseIDs)
		if err == nil {
			defer srows.Close()
			for srows.Next() {
				var id, exerciseID string
				var weightKg float64
				var reps int
				if err := srows.Scan(&id, &exerciseID, &weightKg, &reps); err != nil {
					continue
				}
				if e, ok := exerciseMap[exerciseID]; ok {
					e.Sets = append(e.Sets, SetDTO{ID: id, WeightKg: weightKg, Reps: reps})
				}
			}
		}
	}

	return workouts, nil
}

// insertExercises writes an exercise tree (exercises + their sets) inside
// an existing transaction. Shared by create, edit, and bulk CSV import.
func insertExercises(ctx context.Context, tx pgx.Tx, workoutID string, exercises []ExerciseInput) error {
	for exIdx, ex := range exercises {
		var exerciseID string
		if err := tx.QueryRow(ctx, `
			insert into workout_exercises (workout_id, name, sort_order) values ($1, $2, $3) returning id
		`, workoutID, ex.Name, exIdx).Scan(&exerciseID); err != nil {
			return err
		}
		for setIdx, s := range ex.Sets {
			if _, err := tx.Exec(ctx, `
				insert into workout_sets (exercise_id, weight_kg, reps, sort_order) values ($1, $2, $3, $4)
			`, exerciseID, s.WeightKg, s.Reps, setIdx); err != nil {
				return err
			}
		}
	}
	return nil
}

func (r *Repo) CreateWorkout(ctx context.Context, userID string, in WorkoutInput) (string, error) {
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return "", err
	}
	defer tx.Rollback(ctx)

	performedAt := time.Now()
	if in.PerformedAt != nil {
		performedAt = *in.PerformedAt
	}

	var workoutID string
	err = tx.QueryRow(ctx, `
		insert into workouts (user_id, type, title, duration_min, intensity, performed_at)
		values ($1, $2, nullif($3, ''), $4, $5, $6) returning id
	`, userID, in.Type, in.Title, in.DurationMin, in.Intensity, performedAt).Scan(&workoutID)
	if err != nil {
		return "", err
	}

	if err := insertExercises(ctx, tx, workoutID, in.Exercises); err != nil {
		return "", err
	}
	if err := tx.Commit(ctx); err != nil {
		return "", err
	}
	return workoutID, nil
}

func (r *Repo) DeleteWorkout(ctx context.Context, userID, workoutID string) error {
	_, err := r.db.Exec(ctx, `delete from workouts where id = $1 and user_id = $2`, workoutID, userID)
	return err
}

// ReplaceWorkout deletes and re-creates a workout's exercises/sets in
// place (simplest correct way to handle "edit" from the frontend, which
// always submits the full exercise list rather than a diff).
func (r *Repo) ReplaceWorkout(ctx context.Context, userID, workoutID string, in WorkoutInput) error {
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	tag, err := tx.Exec(ctx, `
		update workouts set type = $1, title = nullif($2, ''), duration_min = $3, intensity = $4
		where id = $5 and user_id = $6
	`, in.Type, in.Title, in.DurationMin, in.Intensity, workoutID, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}

	if _, err := tx.Exec(ctx, `delete from workout_exercises where workout_id = $1`, workoutID); err != nil {
		return err
	}
	if err := insertExercises(ctx, tx, workoutID, in.Exercises); err != nil {
		return err
	}

	return tx.Commit(ctx)
}

// ReplaceAllWorkouts wipes every existing workout for the user and bulk
// inserts the CSV-derived sessions — mirrors the original "import
// replaces the log" behaviour from the prototype.
func (r *Repo) ReplaceAllWorkouts(ctx context.Context, userID string, sessions []WorkoutInput) error {
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, `delete from workouts where user_id = $1`, userID); err != nil {
		return err
	}

	for _, in := range sessions {
		performedAt := time.Now()
		if in.PerformedAt != nil {
			performedAt = *in.PerformedAt
		}
		var workoutID string
		err := tx.QueryRow(ctx, `
			insert into workouts (user_id, type, title, duration_min, intensity, performed_at)
			values ($1, $2, nullif($3, ''), $4, $5, $6) returning id
		`, userID, in.Type, in.Title, in.DurationMin, in.Intensity, performedAt).Scan(&workoutID)
		if err != nil {
			return err
		}
		if err := insertExercises(ctx, tx, workoutID, in.Exercises); err != nil {
			return err
		}
	}

	return tx.Commit(ctx)
}
