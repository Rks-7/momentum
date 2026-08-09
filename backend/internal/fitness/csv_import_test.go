package fitness

import "testing"

// Timestamp fields contain a comma ("18 Jul 2026, 18:43"), so they must be
// quoted in the CSV itself — exactly as a real export from a workout
// tracker app would quote them.
const sampleCSV = `title,start_time,end_time,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe
Arm & Shoulders,"18 Jul 2026, 18:43","18 Jul 2026, 20:11",Overhead Press (Smith Machine),,,0,normal,35,8,,,
Arm & Shoulders,"18 Jul 2026, 18:43","18 Jul 2026, 20:11",Overhead Press (Smith Machine),,,1,normal,35,7,,,
Arm & Shoulders,"18 Jul 2026, 18:43","18 Jul 2026, 20:11",Front Raise (Cable),,,0,normal,15,12,,,
Leg Day,"16 Jul 2026, 20:37","16 Jul 2026, 22:27",Hack Squat (Machine),,,0,normal,110,14,,,
Leg Day,"16 Jul 2026, 20:37","16 Jul 2026, 22:27",Hack Squat (Machine),,,1,normal,100,9,,,
`

func TestParseWorkoutCSV_GroupsSessionsByTitleAndStartTime(t *testing.T) {
	sessions, err := ParseWorkoutCSV(sampleCSV)
	if err != nil {
		t.Fatalf("ParseWorkoutCSV returned error: %v", err)
	}
	if len(sessions) != 2 {
		t.Fatalf("expected 2 sessions, got %d", len(sessions))
	}
}

func TestParseWorkoutCSV_ClubsSameExerciseIntoOneEntry(t *testing.T) {
	sessions, err := ParseWorkoutCSV(sampleCSV)
	if err != nil {
		t.Fatalf("ParseWorkoutCSV returned error: %v", err)
	}

	var armSession *WorkoutInput
	for i := range sessions {
		if sessions[i].Title == "Arm & Shoulders" {
			armSession = &sessions[i]
		}
	}
	if armSession == nil {
		t.Fatal("expected an 'Arm & Shoulders' session in the parsed output")
	}
	if len(armSession.Exercises) != 2 {
		t.Fatalf("expected 2 distinct exercises (Overhead Press, Front Raise), got %d", len(armSession.Exercises))
	}

	var overheadPress *ExerciseInput
	for i := range armSession.Exercises {
		if armSession.Exercises[i].Name == "Overhead Press (Smith Machine)" {
			overheadPress = &armSession.Exercises[i]
		}
	}
	if overheadPress == nil {
		t.Fatal("expected an 'Overhead Press (Smith Machine)' exercise")
	}
	if len(overheadPress.Sets) != 2 {
		t.Fatalf("expected both Overhead Press rows clubbed into 2 sets under one exercise, got %d", len(overheadPress.Sets))
	}
	if overheadPress.Sets[0].WeightKg != 35 || overheadPress.Sets[0].Reps != 8 {
		t.Errorf("unexpected first set values: %+v", overheadPress.Sets[0])
	}
}

func TestParseWorkoutCSV_ComputesDurationFromStartAndEndTime(t *testing.T) {
	sessions, err := ParseWorkoutCSV(sampleCSV)
	if err != nil {
		t.Fatalf("ParseWorkoutCSV returned error: %v", err)
	}
	for _, s := range sessions {
		if s.Title == "Arm & Shoulders" && s.DurationMin != 88 {
			t.Errorf("expected Arm & Shoulders duration to be 88 minutes (18:43 -> 20:11), got %d", s.DurationMin)
		}
		if s.Title == "Leg Day" && s.DurationMin != 110 {
			t.Errorf("expected Leg Day duration to be 110 minutes (20:37 -> 22:27), got %d", s.DurationMin)
		}
	}
}

func TestParseWorkoutCSV_EmptyInputReturnsNoSessions(t *testing.T) {
	sessions, err := ParseWorkoutCSV("title,start_time,end_time,exercise_title,weight_kg,reps\n")
	if err != nil {
		t.Fatalf("ParseWorkoutCSV returned error on header-only input: %v", err)
	}
	if len(sessions) != 0 {
		t.Errorf("expected 0 sessions from a header-only CSV, got %d", len(sessions))
	}
}

func TestParseWorkoutCSV_SkipsRowsMissingRequiredFields(t *testing.T) {
	csv := `title,start_time,end_time,exercise_title,weight_kg,reps
,"18 Jul 2026, 18:43","18 Jul 2026, 20:11",Overhead Press,35,8
Arm & Shoulders,,"18 Jul 2026, 20:11",Overhead Press,35,8
`
	sessions, err := ParseWorkoutCSV(csv)
	if err != nil {
		t.Fatalf("ParseWorkoutCSV returned error: %v", err)
	}
	if len(sessions) != 0 {
		t.Errorf("expected rows with missing title/start_time to be skipped, got %d sessions", len(sessions))
	}
}
