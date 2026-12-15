-- OMAR KNOWS: spoken answers. Counts characters sent to the voice service, remembers repeated answers, stores finished recordings.
create or replace function public.omar_add(kind_in text, amount int, cap int) returns boolean language plpgsql security definer set search_path = '' as $$
declare total int;
begin
  insert into public.omar_usage as u (day, kind, n) values (current_date, kind_in, amount)
  on conflict (day, kind) do update set n = u.n + excluded.n where u.n + excluded.n <= cap returning n into total;
  return coalesce(total <= cap, false);
end $$;
revoke execute on function public.omar_add(text, int, int) from public, anon, authenticated;
grant execute on function public.omar_add(text, int, int) to service_role;
-- the question itself is never stored, only a fingerprint of it
create table if not exists public.omar_answers (fingerprint text primary key, reply text not null, created_at timestamptz not null default now());
alter table public.omar_answers enable row level security;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('omar-voice', 'omar-voice', true, 2097152, array['audio/mpeg']) on conflict (id) do nothing;
