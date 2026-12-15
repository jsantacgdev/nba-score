import { supabase } from '@/lib/supabase';
import type { Team, TeamSeason, TeamSeasonPlayer, TeamTitle } from '@/types/domain';
import type { Database } from '@/types/database';
import type { Game } from '@/types/domain';

type TeamRow = Database['public']['Tables']['teams']['Row'];

function mapTeam(row: TeamRow): Team {
  return {
    id: row.id,
    name: row.name,
    fullName: row.full_name,
    abbreviation: row.abbreviation,
    city: row.city,
    conference: row.conference as 'East' | 'West',
    logoUrl: row.logo_url ?? undefined,
  };
}

export async function fetchTeams(): Promise<Team[]> {
  const { data, error } = await supabase.from('teams').select('*').order('full_name');

  if (error) throw error;
  return data.map(mapTeam);
}

export async function fetchTeamById(teamId: string): Promise<Team | null> {
  const { data, error } = await supabase.from('teams').select('*').eq('id', teamId).single();

  if (error) {
    if (error.code === 'PGRST116') return null; // not found
    throw error;
  }
  return mapTeam(data);
}

export async function fetchTeamGames(teamId: string, season?: string): Promise<Game[]> {
  if (!season) return [];

  const { data, error } = await supabase.rpc('team_games', {
    target_team_id: teamId,
    target_season: season,
  });

  if (error) throw error;

  return (data ?? []).map((row) => ({
    id: row.id ?? '',
    startsAt: new Date(row.starts_at ?? ''),
    status: row.status as Game['status'],
    seasonType: (row.season_type ?? 'regular') as Game['seasonType'],
    period: row.period ?? 0,
    timeRemaining: row.time_remaining ?? undefined,
    scoreHome: row.score_home ?? 0,
    scoreAway: row.score_away ?? 0,
    seriesWins:
      row.series_wins_home !== null && row.series_wins_away !== null
        ? { home: row.series_wins_home, away: row.series_wins_away }
        : undefined,
    playoffRound: row.playoff_round ?? undefined,
    titleDecider: row.title_decider ?? false,
    homeTeam: {
      id: row.home_team_id ?? '',
      name: row.home_name ?? '',
      fullName: row.home_name ?? '',
      city: '',
      abbreviation: row.home_abbreviation ?? '',
      conference: 'East' as const,
      logoUrl: row.home_logo_url ?? undefined,
    },
    awayTeam: {
      id: row.away_team_id ?? '',
      name: row.away_name ?? '',
      fullName: row.away_name ?? '',
      city: '',
      abbreviation: row.away_abbreviation ?? '',
      conference: 'East' as const,
      logoUrl: row.away_logo_url ?? undefined,
    },
  }));
}

function num(value: number | string | null): number | null {
  return value === null || value === undefined ? null : Number(value);
}

export async function fetchTeamSeasonRoster(
  teamId: string,
  season: string,
): Promise<TeamSeasonPlayer[]> {
  const { data, error } = await supabase.rpc('team_season_roster', {
    target_team_id: teamId,
    target_season: season,
  });

  if (error) throw error;

  return (data ?? []).map((row) => ({
    playerId: row.player_id ?? '',
    firstName: row.first_name ?? '',
    lastName: row.last_name ?? '',
    photoUrl: row.photo_url ?? undefined,
    jerseyNumber: row.jersey_number ?? undefined,
    position: row.player_position ?? undefined,
    gamesPlayed: row.games_played ?? null,
    minutes: num(row.minutes),
    points: num(row.points),
    rebounds: num(row.rebounds),
    assists: num(row.assists),
    steals: num(row.steals),
    blocks: num(row.blocks),
    wonChampionship: row.won_championship ?? false,
  }));
}

/**
 * La plantilla de la temporada en curso: quien está ahora en el equipo, con
 * sus números con él si ya ha jugado.
 *
 * team_season_roster da todos los que han jugado para el equipo esa
 * temporada, que en una cerrada es justo lo que se quiere. En la vigente
 * seguiría enseñando a los traspasados (Porter Jr. en los Nets tras irse a
 * los Pelicans) y no a quien acaba de llegar y aún no ha debutado. Quién
 * está lo dice players.team_id, que se sincroniza con las plantillas de
 * ESPN cada dos horas.
 */
export async function fetchCurrentTeamRoster(
  teamId: string,
  season: string,
): Promise<TeamSeasonPlayer[]> {
  const [temporada, actuales] = await Promise.all([
    fetchTeamSeasonRoster(teamId, season),
    supabase
      .from('players')
      .select('id, first_name, last_name, photo_url, jersey_number, position')
      .eq('team_id', teamId)
      .eq('is_active', true),
  ]);

  if (actuales.error) throw actuales.error;
  const conEsteEquipo = new Map(temporada.map((r) => [r.playerId, r]));

  return (actuales.data ?? [])
    .map((p): TeamSeasonPlayer => {
      const aqui = conEsteEquipo.get(p.id);
      return {
        gamesPlayed: null,
        minutes: null,
        points: null,
        rebounds: null,
        assists: null,
        steals: null,
        blocks: null,
        wonChampionship: false,
        ...aqui,
        playerId: p.id,
        firstName: p.first_name,
        lastName: p.last_name,
        photoUrl: p.photo_url ?? aqui?.photoUrl,
        // El dorsal de ahora: un recién llegado suele cambiarlo, y su fila
        // con el equipo nuevo la crea el box score, que no lo trae
        jerseyNumber: p.jersey_number ?? aqui?.jerseyNumber,
        position: p.position ?? aqui?.position,
      };
    })
    .sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || a.lastName.localeCompare(b.lastName));
}

export async function fetchTeamSeasons(teamId: string): Promise<TeamSeason[]> {
  const { data, error } = await supabase.rpc('team_seasons', {
    target_team_id: teamId,
  });

  if (error) throw error;

  return (data ?? []).map((row) => ({
    season: row.season ?? '',
    players: row.players ?? 0,
    wonChampionship: row.won_championship ?? false,
  }));
}

export async function fetchTeamPalmares(teamId: string): Promise<TeamTitle[]> {
  const { data, error } = await supabase.rpc('team_palmares', {
    target_team_id: teamId,
  });

  if (error) throw error;

  return (data ?? []).map((row) => ({
    competition: (row.competition ?? 'nba') as TeamTitle['competition'],
    season: row.season ?? '',
    year: row.year ?? 0,
  }));
}
