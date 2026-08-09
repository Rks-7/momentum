create table if not exists auth_attempts (
  id         uuid primary key default gen_random_uuid(),
  key        text not null,       -- e.g. "ip:1.2.3.4" or "email:user@example.com"
  route      text not null,       -- e.g. "login", "register", "verify-otp"
  created_at timestamptz not null default now()
);
create index if not exists idx_auth_attempts_key_route_time on auth_attempts(key, route, created_at);

-- Cheap cleanup helper — call periodically (or from a cron) to keep this
-- table small; rows older than a day are never used by the limiter anyway.
create or replace function prune_auth_attempts() returns void as $$
begin
  delete from auth_attempts where created_at < now() - interval '1 day';
end;
$$ language plpgsql;
