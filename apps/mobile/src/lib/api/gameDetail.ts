import { supabase } from '@/lib/supabase';
import { equiposDelPartido } from '@/lib/equipoEnPartido';
import { calculateGameScore } from '@/lib/gameScore';
import type { Game, GameBoxScoreEntry, GameDetail, GameLineupPlayer } from '@/types/domain';
import type { Database } from '@/types/database';

type GameLogRow = Database['public']['Tables']['player_game_log']['Row'];

async function fetchGame(gameId: string): Promise<Game | null> {
  const { data, error } = await supabase
    .from('games')
    .select(
      `*,
       home_team:teams!home_team_id(*),
       away_team:teams!away_team_id(*)`,
    )
    .eq('id', gameId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  const home = Array.isArray(data.home_team) ? data.home_team[0] : data.home_team;
  const away = Array.isArray(data.away_team) ? data.away_team[0] : data.away_team;
  if (!home || !away) return null;

  return {
    id: data.id,
    homeTeam: {
      id: home.id,
      name: home.name,
      fullName: home.full_name,
      abbreviation: home.abbreviation,
      city: home.city,
      conference: home.conference as 'East' | 'West',
      logoUrl: home.logo_url ?? undefined,
    },
    awayTeam: {
      id: away.id,
      name: away.name,
      fullName: away.full_name,
      abbreviation: away.abbreviation,
      city: away.city,
      conference: away.conference as 'East' | 'West',
      logoUrl: away.logo_url ?? undefined,
    },
    startsAt: new Date(data.starts_at),
    status: data.status as Game['status'],
    scoreHome: data.score_home ?? 0,
    scoreAway: data.score_away ?? 0,
    period: data.period ?? undefined,
    timeRemaining: data.time_remaining ?? undefined,
  };
}

function mapBoxScoreEntry(
  log: GameLogRow,
  player: {
    id: string;
    first_name: string;
    last_name: string;
    photo_url: string | null;
  },
  teamId: string,
): GameBoxScoreEntry {
  const baseEntry = {
    playerId: log.player_id,
    firstName: player.first_name,
    lastName: player.last_name,
    photoUrl: player.photo_url ?? undefined,
    teamId,
    // Con los segundos exactos, los minutos salen de ellos y no del redondeo
    minutes: log.seconds_played != null ? log.seconds_played / 60 : (log.minutes ?? 0),
    seconds: log.seconds_played ?? undefined,
    points: log.points ?? 0,
    rebounds: log.rebounds ?? 0,
    assists: log.assists ?? 0,
    steals: log.steals ?? 0,
    blocks: log.blocks ?? 0,
    turnovers: log.turnovers ?? 0,
    fgMade: log.fg_made ?? 0,
    fgAttempted: log.fg_attempted ?? 0,
    fg3Made: log.fg3_made ?? 0,
    fg3Attempted: log.fg3_attempted ?? 0,
    ftMade: log.ft_made ?? 0,
    ftAttempted: log.ft_attempted ?? 0,
    plusMinus: log.plus_minus ?? 0,
  };

  return {
    ...baseEntry,
    gameScore: calculateGameScore(baseEntry),
  };
}

/**
 * Equipos por los que pasó cada jugador en una temporada. Solo se piden los
 * de quienes no traen "is_home", que es lo que dice con quién jugaron.
 */
async function fetchEquiposTemporada(logs: GameLogRow[]): Promise<Map<string, Set<string>>> {
  const equipos = new Map<string, Set<string>>();
  const sinEquipo = logs.filter((l) => l.is_home === null);
  const temporada = sinEquipo.find((l) => l.season)?.season;
  if (!temporada) return equipos;

  const { data, error } = await supabase
    .from('player_season_teams')
    .select('player_id, team_id')
    .eq('season', temporada)
    .in(
      'player_id',
      sinEquipo.map((l) => l.player_id),
    );
  if (error) throw error;

  for (const { player_id, team_id } of data ?? []) {
    if (!equipos.has(player_id)) equipos.set(player_id, new Set());
    equipos.get(player_id)!.add(team_id);
  }
  return equipos;
}

/**
 * Box score de uno o varios partidos de la misma temporada, cada línea con
 * el equipo con el que jugó ese día. Los partidos sin box score no salen.
 */
export async function fetchBoxScores(games: Game[]): Promise<Map<string, GameBoxScoreEntry[]>> {
  const boxScores = new Map<string, GameBoxScoreEntry[]>();
  if (games.length === 0) return boxScores;

  const { data: logs, error: logsError } = await supabase
    .from('player_game_log')
    .select('*')
    .in(
      'game_id',
      games.map((g) => g.id),
    );
  if (logsError) throw logsError;
  if (!logs || logs.length === 0) return boxScores;

  // Traemos datos de los jugadores en una sola query
  const [{ data: players, error: playersError }, equiposTemporada] = await Promise.all([
    supabase
      .from('players')
      .select('id, first_name, last_name, photo_url, team_id')
      .in(
        'id',
        logs.map((l) => l.player_id),
      ),
    fetchEquiposTemporada(logs),
  ]);
  if (playersError) throw playersError;

  const playersMap = new Map((players ?? []).map((p) => [p.id, p]));
  const equipoActual = new Map((players ?? []).map((p) => [p.id, p.team_id]));

  for (const game of games) {
    const suyos = logs.filter((l) => l.game_id === game.id);
    if (suyos.length === 0) continue;

    // Con quién jugó ese día, que no tiene por qué ser su equipo de ahora
    const equipoDe = equiposDelPartido(suyos, equiposTemporada, equipoActual, {
      homeTeamId: game.homeTeam.id,
      awayTeamId: game.awayTeam.id,
      scoreHome: game.scoreHome,
      scoreAway: game.scoreAway,
    });

    // Combinamos logs con datos de jugadores
    const entradas: GameBoxScoreEntry[] = [];
    for (const log of suyos) {
      const player = playersMap.get(log.player_id);
      if (!player) continue;
      entradas.push(mapBoxScoreEntry(log, player, equipoDe.get(log.player_id) ?? ''));
    }
    boxScores.set(game.id, entradas);
  }

  return boxScores;
}

export async function fetchGameDetail(gameId: string): Promise<GameDetail | null> {
  const game = await fetchGame(gameId);
  if (!game) return null;

  // Box score: stats de todos los jugadores en ese partido
  const allEntries = (await fetchBoxScores([game])).get(gameId);

  if (!allEntries) {
    const { data: plantillas, error: plantillaError } = await supabase
      .from('players')
      .select('id, first_name, last_name, photo_url, team_id, position, jersey_number')
      .in('team_id', [game.homeTeam.id, game.awayTeam.id])
      .eq('is_active', true);

    if (plantillaError) throw plantillaError;

    const mapear = (teamId: string): GameLineupPlayer[] =>
      (plantillas ?? [])
        .filter((p) => p.team_id === teamId)
        .map((p) => ({
          playerId: p.id,
          firstName: p.first_name,
          lastName: p.last_name,
          photoUrl: p.photo_url ?? undefined,
          teamId: p.team_id ?? teamId,
          position: p.position ?? undefined,
          jerseyNumber: p.jersey_number ?? undefined,
        }))
        .sort((a, b) => {
          const na = Number(a.jerseyNumber);
          const nb = Number(b.jerseyNumber);
          if (Number.isNaN(na) && Number.isNaN(nb)) return a.lastName.localeCompare(b.lastName);
          if (Number.isNaN(na)) return 1;
          if (Number.isNaN(nb)) return -1;
          return na - nb;
        });

    return {
      game,
      homeRoster: [],
      awayRoster: [],
      mvp: null,
      homeLineup: mapear(game.homeTeam.id),
      awayLineup: mapear(game.awayTeam.id),
    };
  }

  // Separamos por equipo
  const homeRoster = allEntries
    .filter((e) => e.teamId === game.homeTeam.id)
    .sort((a, b) => b.minutes - a.minutes);
  const awayRoster = allEntries
    .filter((e) => e.teamId === game.awayTeam.id)
    .sort((a, b) => b.minutes - a.minutes);

  // MVP: el de mayor Game Score entre los que jugaron
  const playedEntries = allEntries.filter((e) => e.minutes > 0);
  const mvp =
    playedEntries.length > 0
      ? playedEntries.reduce((best, e) => (e.gameScore > best.gameScore ? e : best))
      : null;

  return { game, homeRoster, awayRoster, mvp, homeLineup: [], awayLineup: [] };
}
