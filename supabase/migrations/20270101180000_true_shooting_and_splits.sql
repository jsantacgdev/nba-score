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
  team_games int,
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
  true_shooting_pct numeric,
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
      (2 * h.fg_made + coalesce(h.fg3_made, 0) + h.ft_made)
        / nullif(2 * (h.fg_attempted + 0.44 * h.ft_attempted), 0) as true_shooting_pct,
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
        when 'true_shooting_pct' then
          (2 * h.fg_made + coalesce(h.fg3_made, 0) + h.ft_made)
            / nullif(2 * (h.fg_attempted + 0.44 * h.ft_attempted), 0)
        else h.points
      end as orden
    from player_season_history h
    where h.season = target_season
  ),
  calendario as (
    select e.id, count(*)::int as partidos
    from games g
    cross join lateral (values (g.home_team_id), (g.away_team_id)) e(id)
    where g.season = target_season
      and g.season_type = 'regular'
      and g.status = 'final'
    group by e.id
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
    c.partidos as team_games,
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
    round(b.true_shooting_pct, 3),
    b.fg_made,
    b.fg_attempted,
    b.fg3_made,
    b.fg3_attempted,
    b.ft_made,
    b.ft_attempted
  from base b
  join players p on p.id = b.player_id
  left join teams t on t.id = b.primary_team_id
  left join calendario c on c.id = b.primary_team_id
  where b.orden is not null
  order by b.orden desc nulls last, b.games_played desc
  limit target_limit;
$$;

grant execute on function season_leaders(text, text, int) to anon, authenticated;

create or replace function all_time_leaders(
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
          when 'true_shooting_pct' then 2 * (l.fg_attempted + 0.44 * l.ft_attempted)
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
        when 'true_shooting_pct' then 2 * (t.fg_attempted + 0.44 * t.ft_attempted)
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
        when target_stat in (
          'field_goal_pct', 'three_point_pct', 'free_throw_pct', 'true_shooting_pct'
        )
          then s.suma / nullif(s.intentos, 0)
        else s.suma
      end as total
    from sumas s
    where case target_stat
      when 'field_goal_pct'    then s.suma >= 2000
      when 'three_point_pct'   then s.suma >= 250
      when 'free_throw_pct'    then s.suma >= 1200
      when 'true_shooting_pct' then s.intentos >= 2 * 5000
      else s.suma >= 1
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
      when target_stat in (
          'field_goal_pct', 'three_point_pct', 'free_throw_pct', 'true_shooting_pct'
        )
        then round(x.total, 4)
      else x.total
    end
  from primeros x
  left join players p on p.id = x.player_id
  left join teams e on e.id = p.team_id and p.is_active
  order by x.puesto, x.partidos, x.player_id;
$$;

grant execute on function all_time_leaders(text, int) to anon, authenticated;

create function player_splits(
  target_player_id text,
  target_season text default null
)
returns table (
  grupo text,
  rival_id text,
  rival_abbreviation text,
  rival_logo_url text,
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
  free_throw_pct numeric
)
language sql
stable
as $$
  with partidos as materialized (
    select
      l.*,
      g.home_team_id,
      g.away_team_id,
      row_number() over (order by l.game_date, l.game_id) as orden,
      count(*) over (partition by l.season) as filas,
      coalesce(l.minutes, 0) > 0
        or coalesce(l.seconds_played, 0) > 0
        or coalesce(l.plus_minus, 0) <> 0
        or coalesce(l.points, 0) + coalesce(l.rebounds, 0) + coalesce(l.assists, 0)
         + coalesce(l.steals, 0) + coalesce(l.blocks, 0) + coalesce(l.turnovers, 0)
         + coalesce(l.fg_attempted, 0) + coalesce(l.ft_attempted, 0) > 0 as con_datos
    from player_game_log l
    join games g on g.id = l.game_id
    where l.player_id = target_player_id
      and (target_season is null or l.season = target_season)
      and g.season_type = 'regular'
      and g.status = 'final'
  ),
  conocidos as materialized (
    select
      p.*,
      coalesce(
        case
          when p.is_home then p.home_team_id
          when not p.is_home then p.away_team_id
        end,
        (
          select s.team_id
          from game_starters s
          where s.game_id = p.game_id
            and s.player_id = p.player_id
            and s.team_id in (p.home_team_id, p.away_team_id)
          limit 1
        ),
        (
          select max(t.team_id)
          from player_season_teams t
          where t.player_id = p.player_id
            and t.season = p.season
            and t.team_id in (p.home_team_id, p.away_team_id)
          having count(distinct t.team_id) = 1
        )
      ) as equipo
    from partidos p
  ),
  situados as (
    select
      c.*,
      coalesce(
        c.equipo,
        case
          when v.en_casa > v.fuera then c.home_team_id
          when v.fuera > v.en_casa then c.away_team_id
        end
      ) as mi_equipo
    from conocidos c
    left join lateral (
      select
        count(*) filter (where c.home_team_id in (x.home_team_id, x.away_team_id)) as en_casa,
        count(*) filter (where c.away_team_id in (x.home_team_id, x.away_team_id)) as fuera
      from partidos x
      where c.equipo is null
        and x.season = c.season
        and x.orden <> c.orden
        and x.orden between c.orden - 5 and c.orden + 5
    ) v on true
  ),
  jugados as (
    select
      s.*,
      s.mi_equipo = s.home_team_id as en_casa,
      case
        when s.mi_equipo = s.home_team_id then s.away_team_id
        when s.mi_equipo = s.away_team_id then s.home_team_id
      end as rival,
      row_number() over (order by s.orden desc) as reciente
    from situados s
    left join player_season_history h
      on h.player_id = s.player_id
     and h.season = s.season
    where s.con_datos or h.games_played = s.filas
  ),
  medias as (
    select
      c.clave,
      c.contra,
      count(*)::int as games_played,
      round(avg(j.minutes), 1) as minutes,
      round(avg(j.points), 1) as points,
      round(avg(j.rebounds), 1) as rebounds,
      round(avg(j.assists), 1) as assists,
      round(avg(j.steals), 1) as steals,
      round(avg(j.blocks), 1) as blocks,
      round(avg(j.turnovers), 1) as turnovers,
      round(sum(j.fg_made)::numeric / nullif(sum(j.fg_attempted), 0), 3) as field_goal_pct,
      round(sum(j.fg3_made)::numeric / nullif(sum(j.fg3_attempted), 0), 3) as three_point_pct,
      round(sum(j.ft_made)::numeric / nullif(sum(j.ft_attempted), 0), 3) as free_throw_pct
    from jugados j
    cross join lateral (
      values
        ('total', null::text),
        (case when j.en_casa then 'casa' when not j.en_casa then 'fuera' end, null),
        (case when j.reciente <= 10 then 'ultimos' end, null),
        (case when j.rival is not null then 'rival' end, j.rival)
    ) c(clave, contra)
    where c.clave is not null
    group by c.clave, c.contra
  )
  select
    m.clave,
    m.contra,
    t.abbreviation,
    t.logo_url,
    m.games_played,
    m.minutes,
    m.points,
    m.rebounds,
    m.assists,
    m.steals,
    m.blocks,
    m.turnovers,
    m.field_goal_pct,
    m.three_point_pct,
    m.free_throw_pct
  from medias m
  left join teams t on t.id = m.contra
  order by t.abbreviation nulls first, m.clave;
$$;

grant execute on function player_splits(text, text) to anon, authenticated;
