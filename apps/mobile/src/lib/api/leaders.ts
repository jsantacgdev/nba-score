import { supabase } from '@/lib/supabase';
import { esPorcentaje, llegaAlMinimoDeTiros } from '@/lib/minimosDeTiro';
import type { AllTimeLeaderEntry, LeaderEntry, LeaderStat } from '@/types/domain';

const CAMPO_SQL: Record<LeaderStat, string> = {
  points: 'points',
  rebounds: 'rebounds',
  assists: 'assists',
  steals: 'steals',
  blocks: 'blocks',
  minutes: 'minutes',
  threes: 'threes',
  fieldGoalPct: 'field_goal_pct',
  threePointPct: 'three_point_pct',
  freeThrowPct: 'free_throw_pct',
  trueShootingPct: 'true_shooting_pct',
};

export async function fetchLatestStatsSeason(): Promise<string | null> {
  const { data, error } = await supabase
    .from('player_season_history')
    .select('season')
    .order('season', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data?.season ?? null;
}

/** Las temporadas con medias, de la más reciente a la más antigua. */
export async function fetchStatsSeasons(): Promise<string[]> {
  const { data, error } = await supabase.rpc('stats_seasons');

  if (error) throw error;
  return (data ?? []).map((row) => row.season);
}

/**
 * Para entrar en la clasificación hay que haber jugado al menos este
 * porcentaje de los partidos del que más ha jugado esa temporada. Así una
 * media de 4 partidos no se cuela por delante de una de 24.
 */
const MINIMO_PARTIDOS = 0.5;

/** Basta para traer a todos los jugadores de una temporada (rondan 500). */
const TODA_LA_TEMPORADA = 1000;

/** Todos los jugadores con registro esa temporada, ordenados por el campo. */
export async function fetchSeasonPlayers(season: string, stat: LeaderStat): Promise<LeaderEntry[]> {
  const { data, error } = await supabase.rpc('season_leaders', {
    target_season: season,
    target_stat: CAMPO_SQL[stat],
    target_limit: TODA_LA_TEMPORADA,
  });

  if (error) throw error;

  return (data ?? []).map((row) => ({
    rank: row.puesto,
    playerId: row.player_id,
    playerName: row.player_name,
    photoUrl: row.photo_url ?? undefined,
    teamId: row.team_id ?? undefined,
    teamAbbreviation: row.team_abbreviation ?? undefined,
    teamLogoUrl: row.team_logo_url ?? undefined,
    gamesPlayed: row.games_played ?? 0,
    teamGames: row.team_games,
    minutes: row.minutes,
    points: row.points ?? 0,
    rebounds: row.rebounds,
    assists: row.assists ?? 0,
    steals: row.steals,
    blocks: row.blocks,
    threes: row.threes,
    fieldGoalPct: row.field_goal_pct,
    threePointPct: row.three_point_pct,
    freeThrowPct: row.free_throw_pct,
    trueShootingPct: row.true_shooting_pct,
    fgMade: row.fg_made,
    fgAttempted: row.fg_attempted,
    fg3Made: row.fg3_made,
    ftMade: row.ft_made,
    ftAttempted: row.ft_attempted,
  }));
}

export async function fetchSeasonLeaders(
  season: string,
  stat: LeaderStat,
  limit = 100,
): Promise<LeaderEntry[]> {
  // Se piden todos y se corta aquí: el que más partidos tiene no tiene por
  // qué estar entre los primeros de la estadística elegida
  const jugadores = await fetchSeasonPlayers(season, stat);

  const maxPartidos = jugadores.reduce((max, j) => Math.max(max, j.gamesPlayed), 0);
  const minimo = maxPartidos * MINIMO_PARTIDOS;

  return jugadores
    .filter((j) => j.gamesPlayed >= minimo)
    .filter((j) => !esPorcentaje(stat) || llegaAlMinimoDeTiros(j, stat, season, maxPartidos))
    .slice(0, limit)
    .map((j, i) => ({ ...j, rank: i + 1 }));
}

/** Los que más han sumado en toda la historia, con la temporada en curso. */
export async function fetchAllTimeLeaders(stat: LeaderStat): Promise<AllTimeLeaderEntry[]> {
  const { data, error } = await supabase.rpc('all_time_leaders', {
    target_stat: CAMPO_SQL[stat],
    target_limit: 100,
  });

  if (error) throw error;

  return (data ?? []).map((row) => ({
    rank: row.puesto,
    playerId: row.player_id,
    playerName: row.player_name,
    photoUrl: row.photo_url ?? undefined,
    conFicha: row.has_profile,
    teamAbbreviation: row.team_abbreviation ?? undefined,
    teamLogoUrl: row.team_logo_url ?? undefined,
    gamesPlayed: row.games_played,
    total: row.total,
  }));
}
