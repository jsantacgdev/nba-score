import { fetchBoxScores } from '@/lib/api/gameDetail';
import { fetchGamesByIds } from '@/lib/api/games';
import { ordenarActuaciones } from '@/lib/noche';
import { supabase } from '@/lib/supabase';
import type { FavoritePlayer } from '@/types/domain';

/** Más atrás ya no es "su último partido", es que no está jugando. */
export const DIAS_ATRAS = 30;

/** Los jugadores que se siguen, con lo que hicieron la última vez que jugaron. */
export async function fetchFavoritePlayers(playerIds: string[]): Promise<FavoritePlayer[]> {
  if (playerIds.length === 0) return [];
  const desde = new Date(Date.now() - DIAS_ATRAS * 24 * 3_600_000);

  const [{ data: players, error: playersError }, { data: logs, error: logsError }] =
    await Promise.all([
      supabase.from('players').select('id, first_name, last_name, photo_url').in('id', playerIds),
      supabase
        .from('player_game_log')
        .select('player_id, game_id')
        .in('player_id', playerIds)
        .gte('game_date', desde.toISOString())
        // Convocado pero sin jugar no cuenta como partido
        .gt('minutes', 0)
        .order('game_date', { ascending: false }),
    ]);
  if (playersError) throw playersError;
  if (logsError) throw logsError;

  const ultimo = new Map<string, string>();
  for (const { player_id, game_id } of logs ?? []) {
    if (!ultimo.has(player_id)) ultimo.set(player_id, game_id);
  }

  const partidos = await fetchGamesByIds([...new Set(ultimo.values())]);
  const actuaciones = ordenarActuaciones(partidos, await fetchBoxScores(partidos));

  return (players ?? [])
    .map((p) => ({
      playerId: p.id,
      firstName: p.first_name,
      lastName: p.last_name,
      photoUrl: p.photo_url ?? undefined,
      ultima:
        actuaciones.find((a) => a.playerId === p.id && a.partido.id === ultimo.get(p.id)) ?? null,
    }))
    .sort(
      (a, b) =>
        (b.ultima?.partido.startsAt.getTime() ?? 0) - (a.ultima?.partido.startsAt.getTime() ?? 0) ||
        (b.ultima?.gameScore ?? 0) - (a.ultima?.gameScore ?? 0) ||
        a.lastName.localeCompare(b.lastName),
    );
}
