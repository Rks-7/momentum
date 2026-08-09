alter table habits
  drop column if exists frequency_type,
  drop column if exists frequency_days,
  drop column if exists frequency_count,
  drop column if exists reminder_time,
  drop column if exists position;
