create extension if not exists "pgcrypto";
create extension if not exists "citext";

create table if not exists users (
  id                uuid primary key default gen_random_uuid(),
  email             citext unique not null,
  password_hash     text,
  email_verified_at timestamptz,
  onboarding_completed boolean not null default false,
  display_name      text,
  theme_preference  text not null default 'light' check (theme_preference in ('light', 'dark')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table if not exists otp_codes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  code_hash   text not null,
  purpose     text not null default 'email_verify' check (purpose in ('email_verify', 'login_2fa')),
  expires_at  timestamptz not null,
  consumed_at timestamptz,
  attempt_count int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists idx_otp_codes_user_id on otp_codes(user_id);

create table if not exists sessions (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references users(id) on delete cascade,
  refresh_token_hash text not null,
  expires_at         timestamptz not null,
  revoked_at         timestamptz,
  created_at         timestamptz not null default now()
);
create index if not exists idx_sessions_user_id on sessions(user_id);

create table if not exists habits (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  name        text not null,
  category    text not null default 'fitness',
  streak      int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists idx_habits_user_id on habits(user_id);

create table if not exists habit_completions (
  id           uuid primary key default gen_random_uuid(),
  habit_id     uuid not null references habits(id) on delete cascade,
  completed_on date not null,
  created_at   timestamptz not null default now(),
  unique (habit_id, completed_on)
);
create index if not exists idx_habit_completions_habit_id on habit_completions(habit_id);

create or replace function set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_users_updated_at on users;
create trigger trg_users_updated_at
  before update on users
  for each row execute function set_updated_at();
