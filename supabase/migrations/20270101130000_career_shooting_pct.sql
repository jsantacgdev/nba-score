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
    round(sum(h.fg_made)::numeric / greatest(sum(h.fg_attempted), 1), 4)
      as field_goal_pct,
    round(sum(h.fg3_made)::numeric / greatest(sum(h.fg3_attempted), 1), 4)
      as three_point_pct,
    round(sum(h.ft_made)::numeric / greatest(sum(h.ft_attempted), 1), 4)
      as free_throw_pct,
    count(*) filter (where h.won_championship)::int as championships,
    min(h.season) as first_season,
    max(h.season) as last_season
  from player_season_history h
  where h.player_id = target_player_id
    and h.games_played > 0;
$$;
