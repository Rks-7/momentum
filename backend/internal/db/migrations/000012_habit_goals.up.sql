alter table habits add column goal_id uuid references goals(id) on delete set null;
