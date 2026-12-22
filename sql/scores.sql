-- TAVERNLUCKY: the shared daily high-score board (src/scores.js). Run once in the Supabase SQL editor.
-- Until this is run the site still works: scores stay on each player's own device.
-- One row per finished run: which game, which day (the player's own calendar day), a name of 1-10 letters and digits, the score.
-- Anyone may read and add; nobody can change or delete from the page.
-- NOTE: the page itself sends the score, so a determined person can post a made-up one. Fine for a prototype;
-- a real launch needs the run checked on a server (the day's cards are seeded, so a run can be replayed and verified).
create table if not exists public.tl_scores (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  game text not null check (game ~ '^[a-z0-9-]{1,24}$'),
  day date not null check (day between current_date - 2 and current_date + 2),
  name text not null check (name ~ '^[A-Z0-9]{1,10}$'),
  score integer not null check (score >= 0)
);
create index if not exists tl_scores_top on public.tl_scores (game, day, score desc);
alter table public.tl_scores enable row level security;
create policy "anyone can read scores" on public.tl_scores for select to anon, authenticated using (true);
create policy "anyone can add a score" on public.tl_scores for insert to anon, authenticated with check (true);
grant select, insert on public.tl_scores to anon, authenticated;
