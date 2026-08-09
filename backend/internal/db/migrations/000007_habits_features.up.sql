alter table habits
  add column if not exists frequency_type text not null default 'daily' check (frequency_type in ('daily', 'specific_days', 'weekly_count')),
  add column if not exists frequency_days jsonb,
  add column if not exists frequency_count int,
  add column if not exists reminder_time text,
  add column if not exists position int not null default 0;
