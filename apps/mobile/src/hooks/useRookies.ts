import { useQuery } from '@tanstack/react-query';
import { fetchRookieOdds, fetchSeasonRookies } from '@/lib/api/rookies';

export function useSeasonRookies(season: string | undefined, activo = true) {
  return useQuery({
    queryKey: ['seasonRookies', season],
    queryFn: () => fetchSeasonRookies(season!),
    enabled: !!season && activo,
    staleTime: 1000 * 60 * 60,
  });
}

/** Las cuotas cambian poco de un día a otro: con una hora basta. */
export function useRookieOdds(season: string | undefined, activo = true) {
  return useQuery({
    queryKey: ['rookieOdds', season],
    queryFn: () => fetchRookieOdds(season!),
    enabled: !!season && activo,
    staleTime: 1000 * 60 * 60,
    retry: 1,
  });
}
