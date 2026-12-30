import { useQuery } from '@tanstack/react-query';
import {
  fetchAllTimeLeaders,
  fetchLatestStatsSeason,
  fetchSeasonLeaders,
  fetchStatsSeasons,
} from '@/lib/api/leaders';
import type { LeaderStat } from '@/types/domain';

export function useSeasonLeaders(season: string | undefined, stat: LeaderStat, activo = true) {
  return useQuery({
    queryKey: ['seasonLeaders', season, stat],
    queryFn: () => fetchSeasonLeaders(season!, stat),
    enabled: !!season && activo,
    staleTime: 1000 * 60 * 60,
  });
}

export function useAllTimeLeaders(stat: LeaderStat) {
  return useQuery({
    queryKey: ['allTimeLeaders', stat],
    queryFn: () => fetchAllTimeLeaders(stat),
    staleTime: 1000 * 60 * 60,
  });
}

export function useStatsSeasons() {
  return useQuery({
    queryKey: ['statsSeasons'],
    queryFn: fetchStatsSeasons,
    staleTime: 1000 * 60 * 60,
  });
}

export function useLatestStatsSeason() {
  return useQuery({
    queryKey: ['latestStatsSeason'],
    queryFn: fetchLatestStatsSeason,
    staleTime: 1000 * 60 * 60,
  });
}
