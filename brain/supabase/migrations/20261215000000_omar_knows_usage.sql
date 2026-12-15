-- OMAR KNOWS: counts his answers per day so a busy night cannot run up the bill.
create table if not exists public.omar_usage (day date not null default current_date, kind text not null default 'ask', n int not null default 0, primary key (day, kind));
alter table public.omar_usage enable row level security; -- no policies: only the function's service key can touch it
create or replace function public.omar_bump(kind_in text, cap int) returns boolean language sql security definer set search_path = '' as $$
  insert into public.omar_usage as u (day, kind, n) values (current_date, kind_in, 1)
  on conflict (day, kind) do update set n = u.n + 1 returning n <= cap;
$$;
revoke execute on function public.omar_bump(text, int) from public, anon, authenticated;
grant execute on function public.omar_bump(text, int) to service_role;
