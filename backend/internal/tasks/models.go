package tasks

type TaskInput struct {
	TaskDate string `json:"task_date" binding:"required"` // "2026-07-26"
	Title    string `json:"title" binding:"required"`
	Priority string `json:"priority" binding:"required,oneof=low medium high"`
}

type TaskDTO struct {
	ID        string `json:"id"`
	TaskDate  string `json:"task_date"`
	Title     string `json:"title"`
	Priority  string `json:"priority"`
	Done      bool   `json:"done"`
	SortOrder int    `json:"sort_order"`
}

type ReorderInput struct {
	TaskDate string   `json:"task_date" binding:"required"`
	TaskIDs  []string `json:"task_ids" binding:"required"`
}
