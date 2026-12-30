-- Temporadas anteriores a 1984-85: las carreras completas, desde 1946-47.
--
-- Lo que entonces no se apuntaba va vacío, que no es lo mismo que cero: los
-- rebotes empiezan en 1950-51, los minutos en 1951-52, los robos y los
-- tapones en 1973-74, las pérdidas en 1977-78 y los triples en 1979-80.

-- Quien se retiró antes de 1984-85. Las cargas diarias cruzan jugadores por
-- nombre y no deben mirar a estos: un debutante que se llame igual que uno
-- de los años 60 se quedaría con su ficha.
alter table players add column is_archive boolean not null default false;

-- Los equipos que desaparecieron no están en teams: se guardan sus siglas.
alter table player_season_history add column former_team text;
alter table player_playoff_totals add column former_team text;

alter table player_playoff_totals
  alter column minutes drop not null,
  alter column rebounds drop not null,
  alter column steals drop not null,
  alter column blocks drop not null,
  alter column turnovers drop not null,
  alter column fg3_made drop not null,
  alter column fg3_attempted drop not null;

-- Las temporadas con medias, para poder elegirlas en Líderes. La
-- clasificación tiene las suyas, que salen de los partidos.
create function stats_seasons()
returns table (season text)
language sql
stable
as $$
  select distinct h.season from player_season_history h order by h.season desc;
$$;

grant execute on function stats_seasons() to anon, authenticated;

-- Igual que antes, salvo que cada media divide solo entre los partidos en los
-- que ese dato se apuntaba: los tapones de Kareem son de 1973-74 en adelante
-- y repartirlos entre toda su carrera los dejaría cortos.
create or replace function player_career_totals(target_player_id text)
returns table (
  player_id text,
  seasons int,
  games_played int,
  minutes numeric,
  points numeric,
  rebounds numeric,
  assists numeric,
  steals numeric,
  blocks numeric,
  turnovers numeric,
  field_goal_pct numeric,
  three_point_pct numeric,
  free_throw_pct numeric,
  championships int,
  first_season text,
  last_season text
)
language sql
stable
as $$
  select
    target_player_id as player_id,
    count(*)::int as seasons,
    sum(h.games_played)::int as games_played,
    round(sum(h.minutes * h.games_played)
      / sum(h.games_played) filter (where h.minutes is not null), 1) as minutes,
    round(sum(h.points * h.games_played)
      / sum(h.games_played) filter (where h.points is not null), 1) as points,
    round(sum(h.rebounds * h.games_played)
      / sum(h.games_played) filter (where h.rebounds is not null), 1) as rebounds,
    round(sum(h.assists * h.games_played)
      / sum(h.games_played) filter (where h.assists is not null), 1) as assists,
    round(sum(h.steals * h.games_played)
      / sum(h.games_played) filter (where h.steals is not null), 1) as steals,
    round(sum(h.blocks * h.games_played)
      / sum(h.games_played) filter (where h.blocks is not null), 1) as blocks,
    round(sum(h.turnovers * h.games_played)
      / sum(h.games_played) filter (where h.turnovers is not null), 1) as turnovers,
    round(sum(h.field_goal_pct * h.games_played)
      / sum(h.games_played) filter (where h.field_goal_pct is not null), 3)
      as field_goal_pct,
    round(sum(h.three_point_pct * h.games_played)
      / sum(h.games_played) filter (where h.three_point_pct is not null), 3)
      as three_point_pct,
    round(sum(h.free_throw_pct * h.games_played)
      / sum(h.games_played) filter (where h.free_throw_pct is not null), 3)
      as free_throw_pct,
    count(*) filter (where h.won_championship)::int as championships,
    min(h.season) as first_season,
    max(h.season) as last_season
  from player_season_history h
  where h.player_id = target_player_id
    and h.games_played > 0;
$$;

-- Igual que antes, salvo que una temporada con un equipo desaparecido sale con
-- sus siglas en vez de perderse.
create or replace function player_career(target_player_id text)
returns table (
  season text,
  team_id text,
  team_name text,
  team_abbreviation text,
  team_logo_url text,
  games_played int,
  minutes numeric,
  points numeric,
  rebounds numeric,
  assists numeric,
  steals numeric,
  blocks numeric,
  turnovers numeric,
  field_goal_pct numeric,
  three_point_pct numeric,
  free_throw_pct numeric,
  team_count int,
  won_championship boolean
)
language sql
stable
as $$
  select * from (
    select
      pst.season as season,
      pst.team_id as team_id,
      t.name as team_name,
      t.abbreviation as team_abbreviation,
      t.logo_url as team_logo_url,
      coalesce(pst.games_played, psh.games_played) as games_played,
      coalesce(pst.minutes, psh.minutes) as minutes,
      coalesce(pst.points, psh.points) as points,
      coalesce(pst.rebounds, psh.rebounds) as rebounds,
      coalesce(pst.assists, psh.assists) as assists,
      coalesce(pst.steals, psh.steals) as steals,
      coalesce(pst.blocks, psh.blocks) as blocks,
      coalesce(pst.turnovers, psh.turnovers) as turnovers,
      coalesce(pst.field_goal_pct, psh.field_goal_pct) as field_goal_pct,
      coalesce(pst.three_point_pct, psh.three_point_pct) as three_point_pct,
      coalesce(pst.free_throw_pct, psh.free_throw_pct) as free_throw_pct,
      coalesce(psh.team_count, 1) as team_count,
      coalesce(psh.won_championship and sc.team_id = pst.team_id, false)
        as won_championship
    from player_season_teams pst
    join teams t on t.id = pst.team_id
    left join player_season_history psh
      on psh.player_id = pst.player_id
     and psh.season = pst.season
    left join season_champions sc
      on sc.season = pst.season
     and sc.competition = 'nba'
    where pst.player_id = target_player_id

    union all

    select
      psh.season,
      psh.primary_team_id,
      coalesce(t.name, psh.former_team),
      coalesce(t.abbreviation, psh.former_team),
      t.logo_url,
      psh.games_played,
      psh.minutes,
      psh.points,
      psh.rebounds,
      psh.assists,
      psh.steals,
      psh.blocks,
      psh.turnovers,
      psh.field_goal_pct,
      psh.three_point_pct,
      psh.free_throw_pct,
      coalesce(psh.team_count, 1),
      coalesce(psh.won_championship, false)
        and sc.team_id is not distinct from psh.primary_team_id
    from player_season_history psh
    left join teams t on t.id = psh.primary_team_id
    left join season_champions sc
      on sc.season = psh.season
     and sc.competition = 'nba'
    where psh.player_id = target_player_id
      and not exists (
        select 1
        from player_season_teams x
        where x.player_id = psh.player_id
          and x.season = psh.season
      )
  ) carrera
  order by season desc, coalesce(games_played, 0) desc;
$$;

-- Igual que antes, también con las siglas de los equipos desaparecidos.
create or replace function season_leaders(
  target_season text,
  target_stat text default 'points',
  target_limit int default 100
)
returns table (
  puesto int,
  player_id text,
  player_name text,
  photo_url text,
  team_id text,
  team_abbreviation text,
  team_logo_url text,
  games_played int,
  minutes numeric,
  points numeric,
  rebounds numeric,
  assists numeric,
  steals numeric,
  blocks numeric
)
language sql
stable
as $$
  with base as (
    select
      h.player_id,
      h.games_played,
      h.minutes,
      h.points,
      h.rebounds,
      h.assists,
      h.steals,
      h.blocks,
      h.primary_team_id,
      h.former_team,
      case target_stat
        when 'points'   then h.points
        when 'rebounds' then h.rebounds
        when 'assists'  then h.assists
        when 'steals'   then h.steals
        when 'blocks'   then h.blocks
        when 'minutes'  then h.minutes
        else h.points
      end as orden
    from player_season_history h
    where h.season = target_season
  )
  select
    row_number() over (order by b.orden desc nulls last, b.games_played desc)::int as puesto,
    b.player_id,
    trim(p.first_name || ' ' || p.last_name) as player_name,
    p.photo_url,
    t.id as team_id,
    coalesce(t.abbreviation, b.former_team) as team_abbreviation,
    t.logo_url as team_logo_url,
    b.games_played,
    b.minutes,
    b.points,
    b.rebounds,
    b.assists,
    b.steals,
    b.blocks
  from base b
  join players p on p.id = b.player_id
  left join teams t on t.id = b.primary_team_id
  where b.orden is not null
  order by b.orden desc nulls last, b.games_played desc
  limit target_limit;
$$;
