package achievements

type BadgeDTO struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Sigil    string `json:"sigil"`
	Tier     string `json:"tier"`
	Unlocked bool   `json:"unlocked"`
}

type StatsDTO struct {
	Level     int        `json:"level"`
	XP        int        `json:"xp"`
	XPToNext  int        `json:"xp_to_next"`
	Badges    []BadgeDTO `json:"badges"`
}
