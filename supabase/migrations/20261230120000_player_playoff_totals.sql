-- Playoffs de cada jugador, temporada a temporada.
--
-- player_season_history solo tiene la liga regular, y las líneas por partido
-- empiezan en 2009-10: con ellas a LeBron le faltarían cuatro playoffs y a
-- Kobe la mitad. Aquí van desde 1984-85, como el resto del histórico.
--
-- Son sumas y no medias: así las de toda su carrera salen exactas, también
-- los porcentajes de tiro. En playoffs nadie juega con dos equipos.
create table player_playoff_totals (
  player_id text references players(id) on delete cascade,
  season text not null,
  team_id text references teams(id),
  games_played int not null,
  minutes numeric(6,1) not null,
  points int not null,
  rebounds int not null,
  assists int not null,
  steals int not null,
  blocks int not null,
  turnovers int not null,
  fg_made int not null,
  fg_attempted int not null,
  fg3_made int not null,
  fg3_attempted int not null,
  ft_made int not null,
  ft_attempted int not null,
  updated_at timestamptz default now(),
  primary key (player_id, season)
);

alter table player_playoff_totals enable row level security;

create policy "Public read playoff_totals"
  on player_playoff_totals for select using (true);

-- Los playoffs en curso salen de los box scores ya guardados, igual que las
-- medias de refresh_season_averages, y se llama justo después de ella.
create function refresh_playoff_totals(target_season text)
returns int
language sql
as $$
  with lineas as (
    select
      l.*,
      coalesce(
        case
          when l.is_home then g.home_team_id
          when not l.is_home then g.away_team_id
        end,
        gs.team_id,
        case when p.team_id in (g.home_team_id, g.away_team_id) then p.team_id end
      ) as team_id
    from player_game_log l
    join games g on g.id = l.game_id
    join players p on p.id = l.player_id
    left join game_starters gs
      on gs.game_id = l.game_id
     and gs.player_id = l.player_id
    where l.season = target_season
      and g.season_type = 'playoffs'
      and g.status = 'final'
      -- Quien se quedó en el banquillo también puede tener línea, a cero
      and (l.minutes > 0 or l.seconds_played > 0)
  ),
  guardadas as (
    insert into player_playoff_totals as t (
      player_id, season, team_id, games_played, minutes, points, rebounds,
      assists, steals, blocks, turnovers, fg_made, fg_attempted, fg3_made,
      fg3_attempted, ft_made, ft_attempted
    )
    select
      player_id,
      target_season,
      mode() within group (order by team_id),
      count(*),
      coalesce(sum(minutes), 0),
      coalesce(sum(points), 0),
      coalesce(sum(rebounds), 0),
      coalesce(sum(assists), 0),
      coalesce(sum(steals), 0),
      coalesce(sum(blocks), 0),
      coalesce(sum(turnovers), 0),
      coalesce(sum(fg_made), 0),
      coalesce(sum(fg_attempted), 0),
      coalesce(sum(fg3_made), 0),
      coalesce(sum(fg3_attempted), 0),
      coalesce(sum(ft_made), 0),
      coalesce(sum(ft_attempted), 0)
    from lineas
    group by player_id
    on conflict (player_id, season) do update set
      -- En temporadas pasadas la línea no dice de qué lado jugó
      team_id = coalesce(excluded.team_id, t.team_id),
      games_played = excluded.games_played,
      minutes = excluded.minutes,
      points = excluded.points,
      rebounds = excluded.rebounds,
      assists = excluded.assists,
      steals = excluded.steals,
      blocks = excluded.blocks,
      turnovers = excluded.turnovers,
      fg_made = excluded.fg_made,
      fg_attempted = excluded.fg_attempted,
      fg3_made = excluded.fg3_made,
      fg3_attempted = excluded.fg3_attempted,
      ft_made = excluded.ft_made,
      ft_attempted = excluded.ft_attempted,
      updated_at = now()
    where (
        t.team_id, t.games_played, t.minutes, t.points, t.rebounds, t.assists,
        t.steals, t.blocks, t.turnovers, t.fg_made, t.fg_attempted, t.fg3_made,
        t.fg3_attempted, t.ft_made, t.ft_attempted
      ) is distinct from (
        coalesce(excluded.team_id, t.team_id), excluded.games_played,
        excluded.minutes, excluded.points, excluded.rebounds,
        excluded.assists, excluded.steals, excluded.blocks,
        excluded.turnovers, excluded.fg_made, excluded.fg_attempted,
        excluded.fg3_made, excluded.fg3_attempted, excluded.ft_made,
        excluded.ft_attempted
      )
    returning 1
  )
  select count(*)::int from guardadas;
$$;

revoke execute on function refresh_playoff_totals(text) from public, anon, authenticated;
grant execute on function refresh_playoff_totals(text) to service_role;
