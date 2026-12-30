import { supabase } from '@/lib/supabase';
import type {
  AwardCode,
  LineaCarrera,
  Player,
  PlayerAward,
  PlayerCareerEntry,
  PlayerCareerTotals,
  PlayerGameLogEntry,
  PlayerSeasonStats,
  PlayoffsJugador,
  TemporadaJugador,
} from '@/types/domain';
import type { Database } from '@/types/database';

type PlayerRow = Database['public']['Tables']['players']['Row'];
type GameLogRow = Database['public']['Tables']['player_game_log']['Row'];
type SeasonStatsRow = Database['public']['Tables']['player_season_stats']['Row'];

function mapPlayer(row: PlayerRow): Player {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    teamId: row.team_id ?? '',
    position: row.position ?? undefined,
    jerseyNumber: row.jersey_number ?? undefined,
    photoUrl: row.photo_url ?? undefined,
    isActive: row.is_active ?? true,
    height: row.height ?? undefined,
    heightCm: row.height_cm ?? undefined,
    weightKg: row.weight_kg ?? undefined,
    birthDate: row.birth_date ? new Date(row.birth_date) : undefined,
    experience: row.experience ?? undefined,
    college: row.college ?? undefined,
  };
}

export async function fetchPlayersByTeam(teamId: string): Promise<Player[]> {
  const { data, error } = await supabase
    .from('players')
    .select('*')
    .eq('team_id', teamId)
    .eq('is_active', true)
    .order('last_name');

  if (error) throw error;
  return data.map(mapPlayer);
}

function mapSeasonStats(row: SeasonStatsRow): PlayerSeasonStats {
  return {
    playerId: row.player_id,
    season: row.season,
    gamesPlayed: row.games_played ?? 0,
    minutes: row.minutes ?? 0,
    points: row.points ?? 0,
    rebounds: row.rebounds ?? 0,
    assists: row.assists ?? 0,
    steals: row.steals ?? 0,
    blocks: row.blocks ?? 0,
    fieldGoalPct: row.field_goal_pct ?? 0,
    threePointPct: row.three_point_pct ?? 0,
    freeThrowPct: row.free_throw_pct ?? 0,
  };
}

export async function fetchSeasonStatsByTeam(
  teamId: string,
): Promise<Map<string, PlayerSeasonStats>> {
  const { data: players, error: playersError } = await supabase
    .from('players')
    .select('id')
    .eq('team_id', teamId);

  if (playersError) throw playersError;
  const playerIds = players.map((p) => p.id);

  if (playerIds.length === 0) return new Map();

  const { data, error } = await supabase
    .from('player_season_stats')
    .select('*')
    .in('player_id', playerIds);

  if (error) throw error;

  const map = new Map<string, PlayerSeasonStats>();
  for (const row of data) {
    map.set(row.player_id, mapSeasonStats(row));
  }
  return map;
}

function mapGameLog(row: GameLogRow, fallbackDate?: string | null): PlayerGameLogEntry {
  const dateStr = row.game_date ?? fallbackDate ?? null;

  return {
    playerId: row.player_id,
    gameId: row.game_id,
    gameDate: dateStr ? new Date(dateStr) : null,
    season: row.season ?? undefined,
    matchup: row.matchup ?? undefined,
    isHome: row.is_home ?? undefined,
    opponentAbbreviation: row.opponent_abbreviation ?? undefined,
    winLoss: (row.win_loss as 'W' | 'L') ?? undefined,
    // Con los segundos exactos, los minutos salen de ellos y no del redondeo
    minutes: row.seconds_played != null ? row.seconds_played / 60 : (row.minutes ?? 0),
    seconds: row.seconds_played ?? undefined,
    points: row.points ?? 0,
    rebounds: row.rebounds ?? 0,
    assists: row.assists ?? 0,
    steals: row.steals ?? 0,
    blocks: row.blocks ?? 0,
    turnovers: row.turnovers ?? 0,
    fgMade: row.fg_made ?? 0,
    fgAttempted: row.fg_attempted ?? 0,
    fg3Made: row.fg3_made ?? 0,
    fg3Attempted: row.fg3_attempted ?? 0,
    ftMade: row.ft_made ?? 0,
    ftAttempted: row.ft_attempted ?? 0,
    plusMinus: row.plus_minus ?? 0,
  };
}

export async function fetchPlayerById(playerId: string): Promise<Player | null> {
  const { data, error } = await supabase.from('players').select('*').eq('id', playerId).single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }
  return mapPlayer(data);
}

export async function fetchPlayerSeasonStats(playerId: string): Promise<PlayerSeasonStats | null> {
  const { data, error } = await supabase
    .from('player_season_stats')
    .select('*')
    .eq('player_id', playerId)
    .order('season', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data ? mapSeasonStats(data) : null;
}

export async function fetchPlayerGameLog(
  playerId: string,
  season?: string,
): Promise<PlayerGameLogEntry[]> {
  let query = supabase
    .from('player_game_log')
    .select('*')
    .eq('player_id', playerId)
    .order('game_date', { ascending: false, nullsFirst: false });

  if (season) {
    query = query.eq('season', season);
  }

  const { data: logData, error: logError } = await query;

  if (logError) throw logError;
  if (!logData || logData.length === 0) return [];

  const gameIds = logData.map((l) => l.game_id);
  const { data: gamesData, error: gamesError } = await supabase
    .from('games')
    .select(
      `id, starts_at, score_home, score_away, season_type,
       home_team:teams!home_team_id(id, abbreviation, logo_url),
       away_team:teams!away_team_id(id, abbreviation, logo_url)`,
    )
    .in('id', gameIds);

  if (gamesError) throw gamesError;

  const gamesMap = new Map((gamesData ?? []).map((g) => [g.id, g]));

  return logData.map((row) => {
    const game = gamesMap.get(row.game_id);
    const entry = mapGameLog(row, game?.starts_at);

    if (game) {
      entry.seasonType = game.season_type ?? undefined;
      const home = Array.isArray(game.home_team) ? game.home_team[0] : game.home_team;
      const away = Array.isArray(game.away_team) ? game.away_team[0] : game.away_team;

      entry.game = {
        homeTeamId: home?.id ?? '',
        awayTeamId: away?.id ?? '',
        homeTeamAbbr: home?.abbreviation ?? '',
        awayTeamAbbr: away?.abbreviation ?? '',
        homeTeamLogo: home?.logo_url ?? undefined,
        awayTeamLogo: away?.logo_url ?? undefined,
        scoreHome: game.score_home ?? 0,
        scoreAway: game.score_away ?? 0,
      };
    }

    return entry;
  });
}

/** Lo máximo que devuelve la base en una consulta. */
const FILAS_POR_PAGINA = 1000;

/** Todos los partidos que ha jugado, del más reciente al más antiguo. */
export async function fetchLineasCarrera(playerId: string): Promise<LineaCarrera[]> {
  const lineas: LineaCarrera[] = [];

  // Los más veteranos pasan de mil partidos y no caben en una consulta
  for (let desde = 0; ; desde += FILAS_POR_PAGINA) {
    const { data, error } = await supabase
      .from('player_game_log')
      .select(
        'game_id, game_date, season, opponent_abbreviation, minutes, seconds_played, points, rebounds, assists, steals, blocks, fg3_made',
      )
      .eq('player_id', playerId)
      .order('game_date', { ascending: false })
      .order('game_id', { ascending: false })
      .range(desde, desde + FILAS_POR_PAGINA - 1);
    if (error) throw error;

    for (const l of data) {
      // Convocado pero sin jugar: ni corta una racha ni suma un partido
      if ((!l.minutes && !l.seconds_played) || !l.game_date || !l.season) continue;
      lineas.push({
        gameId: l.game_id,
        date: new Date(l.game_date),
        season: l.season,
        opponentAbbreviation: l.opponent_abbreviation ?? undefined,
        points: l.points ?? 0,
        rebounds: l.rebounds ?? 0,
        assists: l.assists ?? 0,
        steals: l.steals ?? 0,
        blocks: l.blocks ?? 0,
        threes: l.fg3_made ?? 0,
      });
    }
    if (data.length < FILAS_POR_PAGINA) return lineas;
  }
}

/** Deja el hueco como está: lo que no se apuntaba no es un cero. */
function num(value: number | string | null): number | null {
  return value === null || value === undefined ? null : Number(value);
}

export async function fetchPlayerCareer(playerId: string): Promise<PlayerCareerEntry[]> {
  const { data, error } = await supabase.rpc('player_career', {
    target_player_id: playerId,
  });

  if (error) throw error;

  const carrera = (data ?? []).map((row) => ({
    season: row.season ?? '',
    teamId: row.team_id ?? '',
    teamName: row.team_name ?? '',
    teamAbbreviation: row.team_abbreviation ?? '',
    teamLogoUrl: row.team_logo_url ?? undefined,
    gamesPlayed: row.games_played ?? null,
    minutes: num(row.minutes),
    points: num(row.points),
    rebounds: num(row.rebounds),
    assists: num(row.assists),
    steals: num(row.steals),
    blocks: num(row.blocks),
    turnovers: num(row.turnovers),
    fieldGoalPct: num(row.field_goal_pct),
    threePointPct: num(row.three_point_pct),
    freeThrowPct: num(row.free_throw_pct),
    teamCount: row.team_count ?? 1,
    wonChampionship: row.won_championship ?? false,
  }));

  return conEquipoRecienteArriba(playerId, carrera);
}

/**
 * En una temporada con traspaso, el último equipo va arriba, como el resto
 * de la tabla, que va de lo más reciente a lo más antiguo.
 *
 * player_career ordena los equipos de una temporada por partidos jugados:
 * Murphy III salía con NOP (16) encima de BKN (1) justo después de llegar
 * a Brooklyn. Aquí manda la fecha del último partido con cada equipo.
 *
 * El registro de partidos no dice con qué equipo jugó (en las temporadas
 * pasadas "matchup" e "is_home" vienen vacíos), pero el partido sí dice
 * quién era local y quién visitante: de los dos, el suyo es el que está
 * entre sus equipos de esa temporada. Un partido entre dos de sus equipos
 * no dice nada y se salta.
 *
 * Una temporada solo se reordena si todos sus equipos tienen fecha; si no,
 * se queda el orden por partidos.
 */
async function conEquipoRecienteArriba(
  playerId: string,
  carrera: PlayerCareerEntry[],
): Promise<PlayerCareerEntry[]> {
  const equiposPorTemporada = new Map<string, Set<string>>();
  for (const c of carrera) {
    if (!equiposPorTemporada.has(c.season)) equiposPorTemporada.set(c.season, new Set());
    equiposPorTemporada.get(c.season)!.add(c.teamId);
  }
  const conTraspaso = [...equiposPorTemporada].filter(([, e]) => e.size > 1).map(([t]) => t);
  if (conTraspaso.length === 0) return carrera;

  try {
    const { data: partidos, error } = await supabase
      .from('player_game_log')
      .select('game_id, season, game_date')
      .eq('player_id', playerId)
      .in('season', conTraspaso);
    if (error) throw error;
    if (!partidos?.length) return carrera;

    const { data: juegos, error: errorJuegos } = await supabase
      .from('games')
      .select('id, starts_at, home_team_id, away_team_id')
      .in(
        'id',
        partidos.map((p) => p.game_id),
      );
    if (errorJuegos) throw errorJuegos;
    const juegoPorId = new Map((juegos ?? []).map((j) => [j.id, j]));

    const ultimo = new Map<string, number>();
    for (const p of partidos) {
      const juego = juegoPorId.get(p.game_id);
      const suyos = p.season ? equiposPorTemporada.get(p.season) : undefined;
      if (!juego || !suyos) continue;
      const candidatos = [juego.home_team_id, juego.away_team_id].filter(
        (t): t is string => !!t && suyos.has(t),
      );
      const fecha = Date.parse(p.game_date ?? juego.starts_at ?? '');
      if (candidatos.length !== 1 || Number.isNaN(fecha)) continue;
      const clave = `${p.season}|${candidatos[0]}`;
      ultimo.set(clave, Math.max(ultimo.get(clave) ?? 0, fecha));
    }

    const fecha = (c: PlayerCareerEntry) => ultimo.get(`${c.season}|${c.teamId}`);
    const reordenables = new Set(
      conTraspaso.filter((t) => carrera.every((c) => c.season !== t || fecha(c) !== undefined)),
    );
    const indice = new Map(carrera.map((c, i) => [c, i]));

    return [...carrera].sort(
      (a, b) =>
        b.season.localeCompare(a.season) ||
        (reordenables.has(a.season) ? fecha(b)! - fecha(a)! : 0) ||
        indice.get(a)! - indice.get(b)!,
    );
  } catch {
    // Es solo el orden: si falla, mejor la carrera por partidos que sin carrera
    return carrera;
  }
}

/** Sus temporadas regulares, de la más reciente a la más antigua. */
export async function fetchTemporadas(playerId: string): Promise<TemporadaJugador[]> {
  const { data, error } = await supabase
    .from('player_season_history')
    .select('*, equipo:teams!primary_team_id(abbreviation, logo_url)')
    .eq('player_id', playerId)
    .gt('games_played', 0)
    .order('season', { ascending: false });
  if (error) throw error;

  return data.map((t) => ({
    season: t.season,
    gamesPlayed: t.games_played ?? 0,
    minutes: t.minutes,
    points: t.points ?? 0,
    rebounds: t.rebounds,
    assists: t.assists ?? 0,
    steals: t.steals,
    blocks: t.blocks,
    turnovers: t.turnovers,
    fieldGoalPct: t.field_goal_pct ?? 0,
    threePointPct: t.three_point_pct,
    freeThrowPct: t.free_throw_pct ?? 0,
    team: t.equipo
      ? { abbreviation: t.equipo.abbreviation, logoUrl: t.equipo.logo_url ?? undefined }
      : t.former_team
        ? { abbreviation: t.former_team }
        : undefined,
    teamCount: t.team_count ?? 1,
  }));
}

/** Los playoffs que ha jugado, del más reciente al más antiguo. */
export async function fetchPlayoffs(playerId: string): Promise<PlayoffsJugador[]> {
  const { data, error } = await supabase
    .from('player_playoff_totals')
    .select('*, equipo:teams!team_id(id, name, abbreviation, logo_url)')
    .eq('player_id', playerId)
    .gt('games_played', 0)
    .order('season', { ascending: false });
  if (error) throw error;

  return data.map((p) => ({
    season: p.season,
    team: p.equipo
      ? {
          id: p.equipo.id,
          name: p.equipo.name,
          abbreviation: p.equipo.abbreviation,
          logoUrl: p.equipo.logo_url ?? undefined,
        }
      : p.former_team
        ? { id: '', name: p.former_team, abbreviation: p.former_team }
        : undefined,
    gamesPlayed: p.games_played,
    minutes: p.minutes,
    points: p.points,
    rebounds: p.rebounds,
    assists: p.assists,
    steals: p.steals,
    blocks: p.blocks,
    turnovers: p.turnovers,
    fgMade: p.fg_made,
    fgAttempted: p.fg_attempted,
    fg3Made: p.fg3_made,
    fg3Attempted: p.fg3_attempted,
    ftMade: p.ft_made,
    ftAttempted: p.ft_attempted,
  }));
}

export async function fetchPlayerCareerTotals(
  playerId: string,
): Promise<PlayerCareerTotals | null> {
  const { data, error } = await supabase.rpc('player_career_totals', {
    target_player_id: playerId,
  });

  if (error) throw error;

  const row = data?.[0];
  if (!row || !row.games_played) return null;

  return {
    playerId,
    seasons: row.seasons ?? 0,
    gamesPlayed: row.games_played ?? 0,
    minutes: num(row.minutes),
    points: Number(row.points ?? 0),
    rebounds: num(row.rebounds),
    assists: Number(row.assists ?? 0),
    steals: num(row.steals),
    blocks: num(row.blocks),
    turnovers: num(row.turnovers),
    fieldGoalPct: Number(row.field_goal_pct ?? 0),
    threePointPct: num(row.three_point_pct),
    freeThrowPct: Number(row.free_throw_pct ?? 0),
    championships: row.championships ?? 0,
    firstSeason: row.first_season ?? '',
    lastSeason: row.last_season ?? '',
  };
}

export async function fetchPlayerAwards(playerId: string): Promise<PlayerAward[]> {
  const { data, error } = await supabase.rpc('player_palmares', {
    target_player_id: playerId,
  });

  if (error) throw error;

  return (data ?? []).map((row) => ({
    season: row.season ?? '',
    award: row.award as AwardCode,
    teamName: row.team_name ?? undefined,
  }));
}
