alter table player_season_history
  add column fg_made int,
  add column fg_attempted int,
  add column fg3_made int,
  add column fg3_attempted int,
  add column ft_made int,
  add column ft_attempted int;

alter table player_all_time_totals
  add column fg_made int,
  add column fg_attempted int,
  add column fg3_made int,
  add column fg3_attempted int,
  add column ft_made int,
  add column ft_attempted int;

create or replace function refresh_season_averages(target_season text)
returns int
language plpgsql
as $$
declare
  jugadores int;
begin
  with lineas as (
    select
      l.player_id,
      coalesce(
        case
          when l.is_home then g.home_team_id
          when not l.is_home then g.away_team_id
        end,
        gs.team_id,
        case when p.team_id in (g.home_team_id, g.away_team_id) then p.team_id end
      ) as team_id,
      p.team_id as team_actual,
      l.minutes,
      l.points,
      l.rebounds,
      l.assists,
      l.steals,
      l.blocks,
      l.turnovers,
      l.fg_made,
      l.fg_attempted,
      l.fg3_made,
      l.fg3_attempted,
      l.ft_made,
      l.ft_attempted
    from player_game_log l
    join games g on g.id = l.game_id
    join players p on p.id = l.player_id
    left join game_starters gs
      on gs.game_id = l.game_id
     and gs.player_id = l.player_id
    where l.season = target_season
      and g.season_type = 'regular'
      and g.status = 'final'
  ),
  limpieza as (
    update player_season_teams pst
    set games_played = null,
        minutes = null,
        points = null,
        rebounds = null,
        assists = null,
        steals = null,
        blocks = null,
        turnovers = null,
        field_goal_pct = null,
        three_point_pct = null,
        free_throw_pct = null,
        updated_at = now()
    where pst.season = target_season
      and pst.games_played is not null
      and not exists (
        select 1
        from lineas l
        where l.player_id = pst.player_id
          and l.team_id = pst.team_id
      )
    returning pst.player_id
  ),
  por_equipo as (
    insert into player_season_teams (
      player_id, season, team_id, games_played, minutes, points, rebounds,
      assists, steals, blocks, turnovers, field_goal_pct, three_point_pct,
      free_throw_pct, updated_at
    )
    select
      t.player_id,
      target_season,
      t.team_id,
      count(*)::int,
      round(avg(t.minutes), 1),
      round(avg(t.points), 1),
      round(avg(t.rebounds), 1),
      round(avg(t.assists), 1),
      round(avg(t.steals), 1),
      round(avg(t.blocks), 1),
      round(avg(t.turnovers), 1),
      coalesce(round(sum(t.fg_made)::numeric / nullif(sum(t.fg_attempted), 0), 3), 0),
      coalesce(round(sum(t.fg3_made)::numeric / nullif(sum(t.fg3_attempted), 0), 3), 0),
      coalesce(round(sum(t.ft_made)::numeric / nullif(sum(t.ft_attempted), 0), 3), 0),
      now()
    from lineas t
    where t.team_id is not null
    group by t.player_id, t.team_id
    on conflict (player_id, season, team_id) do update set
      games_played = excluded.games_played,
      minutes = excluded.minutes,
      points = excluded.points,
      rebounds = excluded.rebounds,
      assists = excluded.assists,
      steals = excluded.steals,
      blocks = excluded.blocks,
      turnovers = excluded.turnovers,
      field_goal_pct = excluded.field_goal_pct,
      three_point_pct = excluded.three_point_pct,
      free_throw_pct = excluded.free_throw_pct,
      updated_at = now()
    where (
        player_season_teams.games_played,
        player_season_teams.minutes,
        player_season_teams.points,
        player_season_teams.rebounds,
        player_season_teams.assists,
        player_season_teams.steals,
        player_season_teams.blocks,
        player_season_teams.turnovers,
        player_season_teams.field_goal_pct,
        player_season_teams.three_point_pct,
        player_season_teams.free_throw_pct
      ) is distinct from (
        excluded.games_played,
        excluded.minutes,
        excluded.points,
        excluded.rebounds,
        excluded.assists,
        excluded.steals,
        excluded.blocks,
        excluded.turnovers,
        excluded.field_goal_pct,
        excluded.three_point_pct,
        excluded.free_throw_pct
      )
    returning player_id
  ),
  por_jugador as (
    insert into player_season_history (
      player_id, season, primary_team_id, team_count, games_played, minutes,
      points, rebounds, assists, steals, blocks, turnovers, field_goal_pct,
      three_point_pct, free_throw_pct, fg_made, fg_attempted, fg3_made,
      fg3_attempted, ft_made, ft_attempted, updated_at
    )
    select
      t.player_id,
      target_season,
      coalesce(
        (
          select principal.team_id
          from lineas principal
          where principal.player_id = t.player_id
            and principal.team_id is not null
          group by principal.team_id
          order by count(*) desc, principal.team_id
          limit 1
        ),
        max(t.team_actual)
      ),
      greatest(count(distinct t.team_id), 1)::int,
      count(*)::int,
      round(avg(t.minutes), 1),
      round(avg(t.points), 1),
      round(avg(t.rebounds), 1),
      round(avg(t.assists), 1),
      round(avg(t.steals), 1),
      round(avg(t.blocks), 1),
      round(avg(t.turnovers), 1),
      coalesce(round(sum(t.fg_made)::numeric / nullif(sum(t.fg_attempted), 0), 3), 0),
      coalesce(round(sum(t.fg3_made)::numeric / nullif(sum(t.fg3_attempted), 0), 3), 0),
      coalesce(round(sum(t.ft_made)::numeric / nullif(sum(t.ft_attempted), 0), 3), 0),
      sum(t.fg_made)::int,
      sum(t.fg_attempted)::int,
      sum(t.fg3_made)::int,
      sum(t.fg3_attempted)::int,
      sum(t.ft_made)::int,
      sum(t.ft_attempted)::int,
      now()
    from lineas t
    group by t.player_id
    on conflict (player_id, season) do update set
      primary_team_id = excluded.primary_team_id,
      team_count = excluded.team_count,
      games_played = excluded.games_played,
      minutes = excluded.minutes,
      points = excluded.points,
      rebounds = excluded.rebounds,
      assists = excluded.assists,
      steals = excluded.steals,
      blocks = excluded.blocks,
      turnovers = excluded.turnovers,
      field_goal_pct = excluded.field_goal_pct,
      three_point_pct = excluded.three_point_pct,
      free_throw_pct = excluded.free_throw_pct,
      fg_made = excluded.fg_made,
      fg_attempted = excluded.fg_attempted,
      fg3_made = excluded.fg3_made,
      fg3_attempted = excluded.fg3_attempted,
      ft_made = excluded.ft_made,
      ft_attempted = excluded.ft_attempted,
      updated_at = now()
    where (
        player_season_history.primary_team_id,
        player_season_history.team_count,
        player_season_history.games_played,
        player_season_history.minutes,
        player_season_history.points,
        player_season_history.rebounds,
        player_season_history.assists,
        player_season_history.steals,
        player_season_history.blocks,
        player_season_history.turnovers,
        player_season_history.field_goal_pct,
        player_season_history.three_point_pct,
        player_season_history.free_throw_pct,
        player_season_history.fg_made,
        player_season_history.fg_attempted,
        player_season_history.fg3_made,
        player_season_history.fg3_attempted,
        player_season_history.ft_made,
        player_season_history.ft_attempted
      ) is distinct from (
        excluded.primary_team_id,
        excluded.team_count,
        excluded.games_played,
        excluded.minutes,
        excluded.points,
        excluded.rebounds,
        excluded.assists,
        excluded.steals,
        excluded.blocks,
        excluded.turnovers,
        excluded.field_goal_pct,
        excluded.three_point_pct,
        excluded.free_throw_pct,
        excluded.fg_made,
        excluded.fg_attempted,
        excluded.fg3_made,
        excluded.fg3_attempted,
        excluded.ft_made,
        excluded.ft_attempted
      )
    returning player_id
  )
  select count(*)::int into jugadores from por_jugador;

  return jugadores;
end;
$$;

grant execute on function refresh_season_averages(text) to service_role;

drop function season_leaders(text, text, int);

create function season_leaders(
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
  blocks numeric,
  threes numeric,
  field_goal_pct numeric,
  three_point_pct numeric,
  free_throw_pct numeric,
  fg_made int,
  fg_attempted int,
  fg3_made int,
  fg3_attempted int,
  ft_made int,
  ft_attempted int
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
      h.fg3_made::numeric / nullif(h.games_played, 0) as threes,
      h.field_goal_pct,
      h.three_point_pct,
      h.free_throw_pct,
      h.fg_made,
      h.fg_attempted,
      h.fg3_made,
      h.fg3_attempted,
      h.ft_made,
      h.ft_attempted,
      h.primary_team_id,
      h.former_team,
      case target_stat
        when 'points'   then h.points
        when 'rebounds' then h.rebounds
        when 'assists'  then h.assists
        when 'steals'   then h.steals
        when 'blocks'   then h.blocks
        when 'minutes'  then h.minutes
        when 'threes'   then h.fg3_made::numeric / nullif(h.games_played, 0)
        when 'field_goal_pct'  then h.fg_made::numeric / greatest(h.fg_attempted, 1)
        when 'three_point_pct' then h.fg3_made::numeric / greatest(h.fg3_attempted, 1)
        when 'free_throw_pct'  then h.ft_made::numeric / greatest(h.ft_attempted, 1)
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
    b.blocks,
    round(b.threes, 1),
    b.field_goal_pct,
    b.three_point_pct,
    b.free_throw_pct,
    b.fg_made,
    b.fg_attempted,
    b.fg3_made,
    b.fg3_attempted,
    b.ft_made,
    b.ft_attempted
  from base b
  join players p on p.id = b.player_id
  left join teams t on t.id = b.primary_team_id
  where b.orden is not null
  order by b.orden desc nulls last, b.games_played desc
  limit target_limit;
$$;

grant execute on function season_leaders(text, text, int) to anon, authenticated;

drop function all_time_leaders(text, int);

create function all_time_leaders(
  target_stat text default 'points',
  target_limit int default 100
)
returns table (
  puesto int,
  player_id text,
  player_name text,
  photo_url text,
  has_profile boolean,
  team_id text,
  team_abbreviation text,
  team_logo_url text,
  games_played int,
  total numeric
)
language sql
stable
as $$
  with recientes as (
    select
      l.player_id,
      count(*) as partidos,
      sum(
        case target_stat
          when 'rebounds' then l.rebounds
          when 'assists'  then l.assists
          when 'steals'   then l.steals
          when 'blocks'   then l.blocks
          when 'minutes'  then l.minutes
          when 'threes'   then l.fg3_made
          when 'field_goal_pct'  then l.fg_made
          when 'three_point_pct' then l.fg3_made
          when 'free_throw_pct'  then l.ft_made
          else l.points
        end
      ) as suma,
      sum(
        case target_stat
          when 'field_goal_pct'  then l.fg_attempted
          when 'three_point_pct' then l.fg3_attempted
          when 'free_throw_pct'  then l.ft_attempted
        end
      ) as intentos
    from player_game_log l
    join games g on g.id = l.game_id
    where l.season > (select max(through_season) from player_all_time_totals)
      and g.season_type = 'regular'
      and g.status = 'final'
    group by l.player_id
  ),
  previos as (
    select
      t.player_id,
      t.player_name,
      t.games_played as partidos,
      case target_stat
        when 'rebounds' then t.rebounds
        when 'assists'  then t.assists
        when 'steals'   then t.steals
        when 'blocks'   then t.blocks
        when 'minutes'  then t.minutes
        when 'threes'   then t.fg3_made
        when 'field_goal_pct'  then t.fg_made
        when 'three_point_pct' then t.fg3_made
        when 'free_throw_pct'  then t.ft_made
        else t.points
      end as suma,
      case target_stat
        when 'field_goal_pct'  then t.fg_attempted
        when 'three_point_pct' then t.fg3_attempted
        when 'free_throw_pct'  then t.ft_attempted
      end as intentos
    from player_all_time_totals t
  ),
  sumas as (
    select
      coalesce(v.player_id, r.player_id) as player_id,
      v.player_name,
      (coalesce(v.partidos, 0) + coalesce(r.partidos, 0))::int as partidos,
      round(coalesce(v.suma + coalesce(r.suma, 0), r.suma)) as suma,
      coalesce(v.intentos + coalesce(r.intentos, 0), r.intentos) as intentos
    from previos v
    full join recientes r on r.player_id = v.player_id
  ),
  valores as (
    select
      s.player_id,
      s.player_name,
      s.partidos,
      case
        when target_stat in ('field_goal_pct', 'three_point_pct', 'free_throw_pct')
          then s.suma / nullif(s.intentos, 0)
        else s.suma
      end as total
    from sumas s
    where s.suma >= case target_stat
      when 'field_goal_pct'  then 2000
      when 'three_point_pct' then 250
      when 'free_throw_pct'  then 1200
      else 1
    end
  ),
  primeros as (
    select
      rank() over (order by t.total desc)::int as puesto,
      t.*
    from valores t
    order by t.total desc, t.partidos, t.player_id
    limit target_limit
  )
  select
    x.puesto,
    x.player_id,
    coalesce(trim(p.first_name || ' ' || p.last_name), x.player_name),
    coalesce(
      p.photo_url,
      'https://cdn.nba.com/headshots/nba/latest/1040x760/' || x.player_id || '.png'
    ),
    p.id is not null,
    e.id,
    e.abbreviation,
    e.logo_url,
    x.partidos,
    case
      when target_stat in ('field_goal_pct', 'three_point_pct', 'free_throw_pct')
        then round(x.total, 4)
      else x.total
    end
  from primeros x
  left join players p on p.id = x.player_id
  left join teams e on e.id = p.team_id and p.is_active
  order by x.puesto, x.partidos, x.player_id;
$$;

grant execute on function all_time_leaders(text, int) to anon, authenticated;
