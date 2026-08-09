alter table users add column if not exists dashboard_order jsonb not null default '["stats", "this_week", "heatmap", "timeline", "quote"]'::jsonb;
