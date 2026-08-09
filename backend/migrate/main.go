package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"strings"

	"github.com/jackc/pgx/v5"
)

func main() {
	// Read .env from parent directory (backend/)
	envPath := "../.env"
	if _, err := os.Stat(envPath); err != nil {
		envPath = ".env"
	}
	env, err := os.ReadFile(envPath)
	if err != nil {
		log.Fatal("Could not read .env: ", err)
	}
	var dbUrl string
	for _, line := range strings.Split(string(env), "\n") {
		if strings.HasPrefix(line, "DATABASE_URL=") {
			dbUrl = strings.TrimSpace(strings.TrimPrefix(line, "DATABASE_URL="))
		}
	}
	if dbUrl == "" {
		log.Fatal("DATABASE_URL not found in .env")
	}
	fmt.Println("Connecting to database...")

	migrations := []struct {
		name string
		sql  string
	}{
		{
			name: "000007_habits_features",
			sql: `
alter table habits
  add column if not exists frequency_type text not null default 'daily' check (frequency_type in ('daily', 'specific_days', 'weekly_count')),
  add column if not exists frequency_days jsonb,
  add column if not exists frequency_count int,
  add column if not exists reminder_time text,
  add column if not exists position int not null default 0;
`,
		},
		{
			name: "000008_body_metrics",
			sql: `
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
`,
		},
		{
			name: "000009_auth_features",
			sql: `
alter table otp_codes drop constraint if exists otp_codes_purpose_check;
alter table otp_codes add constraint otp_codes_purpose_check check (purpose in ('email_verify', 'login_2fa', 'password_reset'));
`,
		},
		{
			name: "000010_dashboard_features",
			sql: `
alter table users add column if not exists dashboard_order jsonb not null default '["stats", "this_week", "heatmap", "timeline", "quote"]'::jsonb;
`,
		},
		{
			name: "000011_solo_leveling_badges",
			sql: `
insert into badges (id, name, sigil, tier) values
  ('sl_rookie',             'Rookie Hunter',        'sword',    'bronze'),
  ('sl_e_rank',             'E-Rank Hunter',        'sword',    'bronze'),
  ('sl_d_rank',             'D-Rank Hunter',        'sword',    'silver'),
  ('sl_c_rank',             'C-Rank Hunter',        'sword',    'silver'),
  ('sl_b_rank',             'B-Rank Hunter',        'shield',   'gold'),
  ('sl_a_rank',             'A-Rank Hunter',        'shield',   'gold'),
  ('sl_s_rank',             'S-Rank Hunter',        'crown',    'legendary'),
  ('sl_shadow_monarch',     'Shadow Monarch',       'crown',    'legendary'),
  ('sl_daily_quest',        'Daily Quest Complete',  'spark',    'bronze'),
  ('sl_shadow_soldier',     'Shadow Soldier',        'skull',    'silver'),
  ('sl_monarchs_successor', 'Monarch''s Successor', 'crown',    'gold'),
  ('sl_berus_loyalty',      'Beru''s Loyalty',       'ant',      'gold'),
  ('sl_igris_discipline',   'Igris'' Discipline',    'shield',   'silver'),
  ('sl_dragon_slayer',      'Dragon Slayer',         'dragon',   'gold'),
  ('sl_ashborns_heir',      'Ashborn''s Heir',       'moon',     'legendary')
on conflict (id) do nothing;
`,
		},
	}

	conn, err := pgx.Connect(context.Background(), dbUrl)
	if err != nil {
		log.Fatal("Connection failed: ", err)
	}
	defer conn.Close(context.Background())

	for _, m := range migrations {
		fmt.Printf("Running migration: %s...\n", m.name)
		_, err = conn.Exec(context.Background(), m.sql)
		if err != nil {
			log.Fatalf("Migration %s failed: %v", m.name, err)
		}
		fmt.Printf("  ✅ %s applied.\n", m.name)
	}

	fmt.Println("\n✅ All migrations applied successfully!")
}
