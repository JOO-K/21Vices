-- 21 VICES ROYALE: ranked ratings (src/royale.js). Run once in the Supabase SQL editor of the 21Vices project.
-- Until this is run, Royale still plays (normal, ranked and bots); ratings are only kept on each player's own device.
-- One row per ranked table a player sits at. A player's rating is their LATEST row. When a ranked table starts, each
-- player writes a row as if they finished last (place 0 = not played out yet); the real place replaces it at the end,
-- so walking out of a losing game does not save your rating.
-- Anyone may read and add; nobody can change or delete from the page.
-- NOTE (prototype): each browser writes its own rating, so a determined person could post a made-up one. A real launch
-- works the ratings out on a server from the table's moves (every hand can be replayed from the seed).
create table if not exists public.tl_royale (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  match text not null check (match ~ '^[a-z0-9]{4,40}$'),
  pid text not null check (pid ~ '^[a-f0-9]{16}(:[a-z0-9]{1,6})?$'),
  name text not null check (name ~ '^[A-Z0-9 ]{1,10}$'),
  place smallint not null check (place between 0 and 6),
  rating integer not null check (rating between 0 and 5000)
);
create index if not exists tl_royale_pid on public.tl_royale (pid, id desc);
alter table public.tl_royale enable row level security;
create policy "anyone can read ratings" on public.tl_royale for select to anon, authenticated using (true);
create policy "anyone can add a rating" on public.tl_royale for insert to anon, authenticated with check (true);
grant select, insert on public.tl_royale to anon, authenticated;
