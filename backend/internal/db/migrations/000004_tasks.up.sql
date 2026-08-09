create table if not exists tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  task_date   date not null,
  title       text not null,
  priority    text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  done        boolean not null default false,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists idx_tasks_user_date on tasks(user_id, task_date);
