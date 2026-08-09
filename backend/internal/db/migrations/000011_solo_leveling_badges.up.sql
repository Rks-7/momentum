-- Solo Leveling themed badges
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
