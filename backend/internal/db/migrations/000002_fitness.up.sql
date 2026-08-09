create table if not exists workouts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references users(id) on delete cascade,
  type         text not null default 'strength',
  title        text,
  duration_min int not null default 0,
  intensity    text not null default 'medium' check (intensity in ('low', 'medium', 'high')),
  performed_at timestamptz not null default now(),
  created_at   timestamptz not null default now()
);
create index if not exists idx_workouts_user_id on workouts(user_id);
create index if not exists idx_workouts_performed_at on workouts(user_id, performed_at);

create table if not exists workout_exercises (
  id          uuid primary key default gen_random_uuid(),
  workout_id  uuid not null references workouts(id) on delete cascade,
  name        text not null,
  sort_order  int not null default 0
);
create index if not exists idx_workout_exercises_workout_id on workout_exercises(workout_id);

create table if not exists workout_sets (
  id          uuid primary key default gen_random_uuid(),
  exercise_id uuid not null references workout_exercises(id) on delete cascade,
  weight_kg   numeric(6,2) not null,
  reps        int not null,
  sort_order  int not null default 0
);
create index if not exists idx_workout_sets_exercise_id on workout_sets(exercise_id);
