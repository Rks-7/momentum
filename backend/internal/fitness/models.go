package fitness

import "time"

type SetInput struct {
	WeightKg float64 `json:"weight_kg" binding:"required,gt=0"`
	Reps     int     `json:"reps" binding:"required,gt=0"`
}

type ExerciseInput struct {
	Name string     `json:"name" binding:"required"`
	Sets []SetInput `json:"sets" binding:"required,min=1,dive"`
}

type WorkoutInput struct {
	Type        string          `json:"type" binding:"required"`
	Title       string          `json:"title"`
	DurationMin int             `json:"duration_min" binding:"required,gt=0"`
	Intensity   string          `json:"intensity" binding:"required,oneof=low medium high"`
	PerformedAt *time.Time      `json:"performed_at"`
	Exercises   []ExerciseInput `json:"exercises"`
}

type SetDTO struct {
	ID       string  `json:"id"`
	WeightKg float64 `json:"weight_kg"`
	Reps     int     `json:"reps"`
}

type ExerciseDTO struct {
	ID   string   `json:"id"`
	Name string   `json:"name"`
	Sets []SetDTO `json:"sets"`
}

type WorkoutDTO struct {
	ID          string        `json:"id"`
	Type        string        `json:"type"`
	Title       string        `json:"title"`
	DurationMin int           `json:"duration_min"`
	Intensity   string        `json:"intensity"`
	PerformedAt time.Time     `json:"performed_at"`
	Exercises   []ExerciseDTO `json:"exercises"`
}
