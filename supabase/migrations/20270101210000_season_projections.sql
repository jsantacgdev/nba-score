create table season_projections (
  season text not null,
  team_id text not null references teams(id) on delete cascade,
  wins numeric not null,
  losses numeric not null,
  wins_low int not null,
  wins_high int not null,
  prob_direct numeric not null,
  prob_play_in numeric not null,
  prob_playoffs numeric not null,
  updated_at timestamptz not null default now(),
  primary key (season, team_id)
);

create index idx_season_projections_team on season_projections(team_id);

alter table season_projections enable row level security;

create policy "Public read season_projections"
  on season_projections for select to anon, authenticated using (true);

grant select on season_projections to anon, authenticated;

create or replace function team_ratings(target_season text)
returns table (team_id text, rating numeric, home_advantage numeric)
language sql
stable
as $$
  with partidos as (
    select g.id, g.status, g.starts_at, t.team_id, t.team_id = g.home_team_id as en_casa
    from games g
    cross join lateral (values (g.home_team_id), (g.away_team_id)) t(team_id)
    where g.season = target_season
      and g.season_type = 'regular'
      and g.status in ('scheduled', 'live', 'final')
  ),
  elegido as (
    select distinct on (p.team_id) p.team_id, p.id, p.en_casa
    from partidos p
    order by p.team_id, p.status = 'final', p.starts_at desc
  )
  select
    e.team_id,
    case when e.en_casa then w.rating_home else w.rating_away end as rating,
    w.ventaja_campo as home_advantage
  from elegido e
  cross join lateral game_win_probability(e.id) w;
$$;

revoke execute on function team_ratings(text) from public, anon, authenticated;
grant execute on function team_ratings(text) to service_role;
