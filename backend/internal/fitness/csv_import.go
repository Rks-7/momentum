package fitness

import (
	"encoding/csv"
	"strconv"
	"strings"
	"time"
)

// ParseWorkoutCSV takes the raw text of an export like Strong/Hevy's CSV
// (columns: title, start_time, end_time, exercise_title, weight_kg, reps, ...)
// and groups it into WorkoutInput sessions — one per (title, start_time)
// pair, with same-named exercises clubbed into a single entry, exactly
// like the original client-side parser.
func ParseWorkoutCSV(raw string) ([]WorkoutInput, error) {
	reader := csv.NewReader(strings.NewReader(raw))
	reader.FieldsPerRecord = -1 // tolerate ragged rows

	header, err := reader.Read()
	if err != nil {
		return nil, err
	}
	col := map[string]int{}
	for i, h := range header {
		col[strings.TrimSpace(strings.ToLower(h))] = i
	}

	type sessionKey struct{ title, start string }
	type building struct {
		title, start, end string
		order              []string
		exercises          map[string]*ExerciseInput
	}
	sessions := map[sessionKey]*building{}
	var order []sessionKey

	get := func(row []string, key string) string {
		idx, ok := col[key]
		if !ok || idx >= len(row) {
			return ""
		}
		return strings.TrimSpace(row[idx])
	}

	for {
		row, err := reader.Read()
		if err != nil {
			break // end of file (or a malformed trailing line) — stop gracefully
		}
		title := get(row, "title")
		start := get(row, "start_time")
		if title == "" || start == "" {
			continue
		}
		key := sessionKey{title, start}
		b, ok := sessions[key]
		if !ok {
			b = &building{title: title, start: start, end: get(row, "end_time"), exercises: map[string]*ExerciseInput{}}
			sessions[key] = b
			order = append(order, key)
		}

		exName := get(row, "exercise_title")
		if exName == "" {
			continue
		}
		weight, wErr := strconv.ParseFloat(get(row, "weight_kg"), 64)
		reps, rErr := strconv.Atoi(get(row, "reps"))
		if wErr != nil || rErr != nil || weight <= 0 || reps <= 0 {
			continue
		}
		ex, ok := b.exercises[exName]
		if !ok {
			ex = &ExerciseInput{Name: exName}
			b.exercises[exName] = ex
			b.order = append(b.order, exName)
		}
		ex.Sets = append(ex.Sets, SetInput{WeightKg: weight, Reps: reps})
	}

	results := make([]WorkoutInput, 0, len(order))
	for _, key := range order {
		b := sessions[key]
		start, sOK := parseWorkoutTimestamp(b.start)
		end, eOK := parseWorkoutTimestamp(b.end)
		duration := 30
		if sOK && eOK {
			d := int(end.Sub(start).Minutes())
			if d > 0 {
				duration = d
			}
		}
		exercises := make([]ExerciseInput, 0, len(b.order))
		for _, name := range b.order {
			exercises = append(exercises, *b.exercises[name])
		}

		input := WorkoutInput{
			Type:        "strength",
			Title:       b.title,
			DurationMin: duration,
			Intensity:   "medium",
			Exercises:   exercises,
		}
		if sOK {
			input.PerformedAt = &start
		}
		results = append(results, input)
	}

	return results, nil
}

// parseWorkoutTimestamp handles the "18 Jul 2026, 18:43" style timestamp
// used by common workout-tracker CSV exports.
func parseWorkoutTimestamp(s string) (time.Time, bool) {
	if s == "" {
		return time.Time{}, false
	}
	layouts := []string{"2 Jan 2006, 15:04", "02 Jan 2006, 15:04"}
	for _, layout := range layouts {
		if t, err := time.Parse(layout, s); err == nil {
			return t, true
		}
	}
	return time.Time{}, false
}
