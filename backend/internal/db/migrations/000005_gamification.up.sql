create table if not exists user_stats (
  user_id     uuid primary key references users(id) on delete cascade,
  level       int not null default 1,
  xp          int not null default 0,
  xp_to_next  int not null default 500
);

create table if not exists badges (
  id    text primary key,     -- e.g. 'first_step'
  name  text not null,
  sigil text not null,        -- crest key rendered client-side (flame, shield, lotus, ...)
  tier  text not null check (tier in ('bronze', 'silver', 'gold', 'legendary'))
);

create table if not exists user_badges (
  user_id    uuid not null references users(id) on delete cascade,
  badge_id   text not null references badges(id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);

insert into badges (id, name, sigil, tier) values
  ('first_step',     'First Step',       'spark',   'bronze'),
  ('consistency_1',  'Consistency I',    'flame',   'silver'),
  ('bookworm',       'Bookworm',         'feather', 'silver'),
  ('perfect_week',   'Perfect Week',     'laurel',  'gold'),
  ('iron_will',      'Iron Will',        'shield',  'gold'),
  ('zen_master',     'Zen Master',       'lotus',   'legendary'),
  ('early_bird',     'Early Bird',       'sun',     'bronze'),
  ('night_owl',      'Night Owl',        'moon',    'silver')
on conflict (id) do nothing;
