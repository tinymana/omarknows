-- Counts Omar's answers per day so a busy night cannot run up the bill.
create table if not exists public.omar_usage (day date primary key, n int not null default 0);
alter table public.omar_usage enable row level security; -- no policies: only the function's service key can touch it
create or replace function public.omar_bump(cap int) returns boolean language sql security definer set search_path = '' as $$
  insert into public.omar_usage as u (day, n) values (current_date, 1)
  on conflict (day) do update set n = u.n + 1 returning n <= cap;
$$;
revoke execute on function public.omar_bump(int) from public, anon, authenticated;
grant execute on function public.omar_bump(int) to service_role;
