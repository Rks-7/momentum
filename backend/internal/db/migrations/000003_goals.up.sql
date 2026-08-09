create table if not exists goals (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references users(id) on delete cascade,
  title      text not null,
  category   text not null default 'fitness',
  deadline   text,
  created_at timestamptz not null default now()
);
create index if not exists idx_goals_user_id on goals(user_id);

create table if not exists goal_milestones (
  id         uuid primary key default gen_random_uuid(),
  goal_id    uuid not null references goals(id) on delete cascade,
  label      text not null,
  done       boolean not null default false,
  sort_order int not null default 0
);
create index if not exists idx_goal_milestones_goal_id on goal_milestones(goal_id);
