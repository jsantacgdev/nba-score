import { useQuery } from '@tanstack/react-query';
import { fetchSeasonProjection } from '@/lib/api/seasonProjection';

export function useSeasonProjection(season?: string, activo = true) {
  return useQuery({
    queryKey: ['seasonProjection', season],
    queryFn: () => fetchSeasonProjection(season!),
    enabled: activo && !!season,
    staleTime: 1000 * 60 * 30,
  });
}
