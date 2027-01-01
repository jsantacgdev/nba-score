import { supabase } from '@/lib/supabase';
import type { SeasonProjection } from '@/types/domain';

export async function fetchSeasonProjection(season: string): Promise<SeasonProjection[]> {
  const { data, error } = await supabase
    .from('season_projections')
    .select(
      'team_id, wins, losses, wins_low, wins_high, prob_direct, prob_play_in, prob_playoffs',
    )
    .eq('season', season)
    .order('wins', { ascending: false });

  if (error) throw error;

  return (data ?? []).map((fila) => {
    const total = Math.round(Number(fila.wins) + Number(fila.losses));
    const wins = Math.round(Number(fila.wins));
    return {
      teamId: fila.team_id,
      wins,
      losses: total - wins,
      winsLow: fila.wins_low,
      winsHigh: fila.wins_high,
      probPlayIn: Number(fila.prob_play_in),
      probPlayoffs: Number(fila.prob_playoffs),
    };
  });
}
