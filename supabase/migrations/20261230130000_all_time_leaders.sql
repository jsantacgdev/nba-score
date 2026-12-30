-- Líderes históricos: quién ha sumado más en toda la historia de la NBA.
--
-- player_season_history empieza en 1984-85, así que con ella a Kareem le
-- faltarían quince temporadas y Wilt no saldría. Aquí va lo que sumó cada
-- jugador hasta through_season, según la NBA. No depende de players porque
-- los que se retiraron antes de 1984 no tienen ficha en la app.
--
-- Vacío no es cero: los rebotes se cuentan desde 1950-51, los minutos desde
-- 1951-52, y los robos y los tapones desde 1973-74.
create table player_all_time_totals (
  player_id text primary key,
  player_name text not null,
  through_season text not null,
  games_played int not null,
  minutes int,
  points int not null,
  rebounds int,
  assists int not null,
  steals int,
  blocks int,
  updated_at timestamptz default now()
);

alter table player_all_time_totals enable row level security;

create policy "Public read all_time_totals"
  on player_all_time_totals for select using (true);

-- A lo guardado se le suman los partidos posteriores, que ya entran cada
-- noche. Así está siempre al día sin volver a preguntar a la NBA, y sigue
-- valiendo cuando empiece otra temporada.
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
  total int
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
          else l.points
        end
      ) as suma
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
        else t.points
      end as suma
    from player_all_time_totals t
  ),
  totales as (
    select
      coalesce(v.player_id, r.player_id) as player_id,
      v.player_name,
      (coalesce(v.partidos, 0) + coalesce(r.partidos, 0))::int as partidos,
      round(coalesce(v.suma + coalesce(r.suma, 0), r.suma))::int as total
    from previos v
    full join recientes r on r.player_id = v.player_id
  ),
  primeros as (
    select
      rank() over (order by t.total desc)::int as puesto,
      t.*
    from totales t
    where t.total > 0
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
    -- El equipo solo dice algo de quien sigue jugando
    e.id,
    e.abbreviation,
    e.logo_url,
    x.partidos,
    x.total
  from primeros x
  left join players p on p.id = x.player_id
  left join teams e on e.id = p.team_id and p.is_active
  order by x.puesto, x.partidos, x.player_id;
$$;

grant execute on function all_time_leaders(text, int) to anon, authenticated;
