package goals

type MilestoneInput struct {
	Label string `json:"label" binding:"required"`
}

type GoalInput struct {
	Title      string           `json:"title" binding:"required"`
	Category   string           `json:"category" binding:"required"`
	Deadline   string           `json:"deadline"`
	Milestones []MilestoneInput `json:"milestones" binding:"required,min=1,dive"`
}

type MilestoneDTO struct {
	ID    string `json:"id"`
	Label string `json:"label"`
	Done  bool   `json:"done"`
}

type LinkedHabitDTO struct {
	ID              string `json:"id"`
	Name            string `json:"name"`
	Streak          int    `json:"streak"`
	DoneToday       bool   `json:"done_today"`
	ConsistencyRate string `json:"consistency_rate"` // e.g. "25/30 days"
}

type GoalDTO struct {
	ID           string             `json:"id"`
	Title        string             `json:"title"`
	Category     string             `json:"category"`
	Deadline     string             `json:"deadline"`
	Milestones   []MilestoneDTO     `json:"milestones"`
	LinkedHabits []LinkedHabitDTO   `json:"linked_habits"`
}
