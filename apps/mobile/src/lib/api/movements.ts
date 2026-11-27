import { supabase } from '@/lib/supabase';
import { sinRepetidos } from './duplicados';
import type {
  DealEntry,
  PlayerInjury,
  PlayerMovement,
  TeamMovement,
} from '@/types/domain';

export async function fetchPlayerMovements(playerId: string): Promise<PlayerMovement[]> {
  const { data, error } = await supabase.rpc('player_movements', {
    target_player_id: playerId,
  });
  if (error) throw error;

  // Un jugador aparece una sola vez en cada operación
  const filas = sinRepetidos(data ?? [], (row) =>
    row.deal_id ? `${row.deal_id}|${row.transaction_type}` : null,
  );

  return filas.map((row) => ({
    id: row.id,
    dealId: row.deal_id ?? undefined,
    type: row.transaction_type,
    date: new Date(row.transaction_date),
    description: row.description,
    fromTeam: row.from_team_id
      ? {
          id: row.from_team_id,
          abbreviation: row.from_abbreviation ?? '?',
          logoUrl: row.from_logo_url ?? undefined,
        }
      : undefined,
    toTeam: row.to_team_id
      ? {
          id: row.to_team_id,
          abbreviation: row.to_abbreviation ?? '?',
          logoUrl: row.to_logo_url ?? undefined,
        }
      : undefined,
  }));
}

export async function fetchTeamMovements(teamId: string): Promise<TeamMovement[]> {
  const { data, error } = await supabase.rpc('team_movements', {
    target_team_id: teamId,
  });
  if (error) throw error;

  // Una pieza por jugador y sentido; las elecciones de draft no tienen
  // jugador y se distinguen por su texto
  const filas = sinRepetidos(data ?? [], (row) =>
    row.deal_id
      ? `${row.deal_id}|${row.player_id ?? row.description}|${row.direction}`
      : null,
  );

  return filas.map((row) => ({
    id: row.id,
    dealId: row.deal_id ?? undefined,
    type: row.transaction_type,
    date: new Date(row.transaction_date),
    description: row.description,
    direction: row.direction === 'in' ? 'in' : 'out',
    playerId: row.player_id ?? undefined,
    playerName: row.player_name || undefined,
    photoUrl: row.photo_url ?? undefined,
    otherTeam: row.other_team_id
      ? {
          id: row.other_team_id,
          abbreviation: row.other_abbreviation ?? '?',
          logoUrl: row.other_logo_url ?? undefined,
        }
      : undefined,
  }));
}

export async function fetchDealDetail(dealId: string): Promise<DealEntry[]> {
  const { data, error } = await supabase.rpc('deal_detail', {
    target_deal_id: dealId,
  });
  if (error) throw error;

  const filas = sinRepetidos(data ?? [], (row) =>
    row.player_id ? `${row.player_id}|${row.to_team_id}` : null,
  );

  return filas.map((row) => ({
    id: row.id,
    date: new Date(row.transaction_date),
    description: row.description,
    playerId: row.player_id ?? undefined,
    playerName: row.player_name || undefined,
    photoUrl: row.photo_url ?? undefined,
    isDraftPick: row.is_draft_pick ?? false,
    draftRound: row.draft_round ?? undefined,
    draftPickYear: row.draft_pick_year ?? undefined,
    draftNote: row.draft_note ?? undefined,
    fromTeam: row.from_team_id
      ? {
          id: row.from_team_id,
          abbreviation: row.from_abbreviation ?? '?',
          name: row.from_name ?? '',
          logoUrl: row.from_logo_url ?? undefined,
        }
      : undefined,
    toTeam: row.to_team_id
      ? {
          id: row.to_team_id,
          abbreviation: row.to_abbreviation ?? '?',
          name: row.to_name ?? '',
          logoUrl: row.to_logo_url ?? undefined,
        }
      : undefined,
  }));
}

export async function fetchPlayerInjuries(playerId: string): Promise<PlayerInjury[]> {
  const { data, error } = await supabase.rpc('player_injury_history', {
    target_player_id: playerId,
  });
  if (error) throw error;

  return (data ?? []).map((row) => ({
    id: row.id,
    status: row.status ?? undefined,
    injuryType: row.injury_type ?? undefined,
    side: row.side ?? undefined,
    returnDate: row.return_date ? new Date(row.return_date) : undefined,
    shortComment: row.short_comment ?? undefined,
    longComment: row.long_comment ?? undefined,
    reportedAt: row.reported_at ? new Date(row.reported_at) : undefined,
    firstSeenAt: row.first_seen_at ? new Date(row.first_seen_at) : undefined,
    isCurrent: row.is_current ?? false,
    teamId: row.team_id ?? undefined,
    teamAbbreviation: row.team_abbreviation ?? undefined,
    teamLogoUrl: row.team_logo_url ?? undefined,
  }));
}

export async function fetchTeamInjuries(
  teamId: string,
): Promise<Record<string, PlayerInjury>> {
  const { data, error } = await supabase
    .from('player_injuries')
    .select('id, player_id, status, injury_type, side, return_date, reported_at, is_current')
    .eq('team_id', teamId)
    .eq('is_current', true)
    .order('reported_at', { ascending: false });

  if (error) throw error;

  const porJugador: Record<string, PlayerInjury> = {};

  for (const row of data ?? []) {
    if (!row.player_id) continue;
    if (porJugador[row.player_id]) continue;

    porJugador[row.player_id] = {
      id: row.id,
      status: row.status ?? undefined,
      injuryType: row.injury_type ?? undefined,
      side: row.side ?? undefined,
      returnDate: row.return_date ? new Date(row.return_date) : undefined,
      reportedAt: row.reported_at ? new Date(row.reported_at) : undefined,
      isCurrent: row.is_current ?? false,
      teamId,
    };
  }

  return porJugador;
}
