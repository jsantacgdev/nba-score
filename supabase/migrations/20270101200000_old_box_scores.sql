create table old_box_scores (
  game_id text primary key references games(id) on delete cascade,
  lines jsonb not null
);

alter table old_box_scores enable row level security;

create policy "Public read old_box_scores"
  on old_box_scores for select using (true);

grant select on old_box_scores to anon, authenticated;
