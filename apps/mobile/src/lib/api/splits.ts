import { supabase } from '@/lib/supabase';
import type { MediasPlayer, PlayerSplits } from '@/types/domain';

const num = (valor: number | null): number | null => (valor === null ? null : Number(valor));

export async function fetchPlayerSplits(playerId: string, season?: string): Promise<PlayerSplits> {
  const { data, error } = await supabase.rpc('player_splits', {
    target_player_id: playerId,
    target_season: season,
  });

  if (error) throw error;

  const filas = (data ?? []).map((row) => ({
    grupo: row.grupo,
    rivalId: row.rival_id ?? undefined,
    rivalAbbreviation: row.rival_abbreviation ?? undefined,
    rivalLogoUrl: row.rival_logo_url ?? undefined,
    medias: {
      gamesPlayed: row.games_played,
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
    } satisfies MediasPlayer,
  }));

  const de = (grupo: string) => filas.find((f) => f.grupo === grupo)?.medias;

  return {
    total: de('total'),
    casa: de('casa'),
    fuera: de('fuera'),
    ultimos: de('ultimos'),
    rivales: filas.flatMap((f) =>
      f.grupo === 'rival' && f.rivalId && f.rivalAbbreviation
        ? [
            {
              teamId: f.rivalId,
              abbreviation: f.rivalAbbreviation,
              logoUrl: f.rivalLogoUrl,
              medias: f.medias,
            },
          ]
        : [],
    ),
  };
}
