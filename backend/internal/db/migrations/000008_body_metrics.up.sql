create table if not exists body_metrics (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references users(id) on delete cascade,
  recorded_on  date not null default current_date,
  weight_kg    numeric(5,2),
  body_fat_pct numeric(4,1),
  chest_cm     numeric(5,1),
  waist_cm     numeric(5,1),
  hips_cm      numeric(5,1),
  bicep_cm     numeric(5,1),
  thigh_cm     numeric(5,1),
  created_at   timestamptz not null default now(),
  unique(user_id, recorded_on)
);
create index if not exists idx_body_metrics_user on body_metrics(user_id, recorded_on);

create table if not exists nutrition_entries (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references users(id) on delete cascade,
  recorded_on  date not null default current_date,
  calories     int not null default 0,
  protein_g    numeric(5,1) not null default 0,
  carbs_g      numeric(5,1) not null default 0,
  fat_g        numeric(5,1) not null default 0,
  note         text,
  created_at   timestamptz not null default now(),
  unique(user_id, recorded_on)
);
create index if not exists idx_nutrition_user on nutrition_entries(user_id, recorded_on);

alter table users add column if not exists daily_calorie_goal int not null default 2000;
