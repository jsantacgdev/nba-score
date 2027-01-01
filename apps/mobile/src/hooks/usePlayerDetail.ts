import { useQuery } from '@tanstack/react-query';
import { fetchCareerHighs } from '@/lib/api/careerHighs';
import {
  fetchLineasCarrera,
  fetchPlayerById,
  fetchPlayerCareer,
  fetchPlayerAwards,
  fetchPlayerCareerTotals,
  fetchPlayerGameLog,
  fetchPlayerSeasonStats,
  fetchPlayoffs,
  fetchTemporadas,
} from '@/lib/api/players';
import { fetchPlayerSplits } from '@/lib/api/splits';

export function usePlayer(playerId: string) {
  return useQuery({
    queryKey: ['player', playerId],
    queryFn: () => fetchPlayerById(playerId),
    enabled: !!playerId,
  });
}

export function usePlayerSeasonStats(playerId: string) {
  return useQuery({
    queryKey: ['playerSeasonStats', playerId],
    queryFn: () => fetchPlayerSeasonStats(playerId),
    enabled: !!playerId,
  });
}

export function usePlayerGameLog(playerId: string, enabled = true, season?: string) {
  return useQuery({
    queryKey: ['playerGameLog', playerId, season],
    queryFn: () => fetchPlayerGameLog(playerId, season),
    enabled: !!playerId && enabled,
  });
}

export function usePlayerCareer(playerId: string) {
  return useQuery({
    queryKey: ['playerCareer', playerId],
    queryFn: () => fetchPlayerCareer(playerId),
    enabled: !!playerId,
    staleTime: 1000 * 60 * 60,
  });
}

export function usePlayerCareerTotals(playerId: string) {
  return useQuery({
    queryKey: ['playerCareerTotals', playerId],
    queryFn: () => fetchPlayerCareerTotals(playerId),
    enabled: !!playerId,
    staleTime: 1000 * 60 * 60,
  });
}

/** Una fila por temporada regular, para comparar jugadores. */
export function useTemporadas(playerId: string) {
  return useQuery({
    queryKey: ['temporadas', playerId],
    queryFn: () => fetchTemporadas(playerId),
    enabled: !!playerId,
    staleTime: 1000 * 60 * 60,
  });
}

export function usePlayoffs(playerId: string) {
  return useQuery({
    queryKey: ['playoffsJugador', playerId],
    queryFn: () => fetchPlayoffs(playerId),
    enabled: !!playerId,
    staleTime: 1000 * 60 * 60,
  });
}

export function usePlayerAwards(playerId: string) {
  return useQuery({
    queryKey: ['playerAwards', playerId],
    queryFn: () => fetchPlayerAwards(playerId),
    enabled: !!playerId,
    staleTime: 1000 * 60 * 60,
  });
}

/** Su carrera partido a partido, para las rachas y los hitos. */
export function useLineasCarrera(playerId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['lineasCarrera', playerId],
    queryFn: () => fetchLineasCarrera(playerId),
    enabled: !!playerId && enabled,
    staleTime: 1000 * 60 * 60,
  });
}

export function usePlayerSplits(playerId: string, season: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['playerSplits', playerId, season ?? 'carrera'],
    queryFn: () => fetchPlayerSplits(playerId, season),
    enabled: !!playerId && enabled,
    staleTime: 1000 * 60 * 60,
  });
}

export function useCareerHighs(playerId?: string) {
  return useQuery({
    queryKey: ['careerHighs', playerId],
    queryFn: () => fetchCareerHighs(playerId!),
    enabled: !!playerId,
    staleTime: 1000 * 60 * 60,
  });
}
