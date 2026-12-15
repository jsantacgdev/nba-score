import { useQuery } from '@tanstack/react-query';
import { fetchPlayersByTeam } from '@/lib/api/players';
import { fetchTeamInjuries } from '@/lib/api/movements';
import {
  fetchCurrentTeamRoster,
  fetchTeamById,
  fetchTeamPalmares,
  fetchTeamSeasonRoster,
  fetchTeamSeasons,
} from '@/lib/api/teams';
import { fetchSeasonStatsByTeam } from '@/lib/api/players';

export function useTeam(teamId: string) {
  return useQuery({
    queryKey: ['team', teamId],
    queryFn: () => fetchTeamById(teamId),
    enabled: !!teamId,
  });
}

export function useTeamRoster(teamId: string) {
  return useQuery({
    queryKey: ['roster', teamId],
    queryFn: () => fetchPlayersByTeam(teamId),
    enabled: !!teamId,
  });
}

export function useTeamSeasonStats(teamId: string) {
  return useQuery({
    queryKey: ['seasonStats', teamId],
    queryFn: () => fetchSeasonStatsByTeam(teamId),
    enabled: !!teamId,
  });
}

/**
 * En la temporada vigente, la plantilla de ahora; en las cerradas, todos
 * los que jugaron para el equipo.
 */
export function useTeamSeasonRoster(teamId: string, season?: string, vigente = false) {
  return useQuery({
    queryKey: ['teamSeasonRoster', teamId, season, vigente],
    queryFn: () =>
      vigente ? fetchCurrentTeamRoster(teamId, season!) : fetchTeamSeasonRoster(teamId, season!),
    enabled: !!teamId && !!season,
    staleTime: 1000 * 60 * 60,
  });
}

export function useTeamSeasons(teamId: string) {
  return useQuery({
    queryKey: ['teamSeasons', teamId],
    queryFn: () => fetchTeamSeasons(teamId),
    enabled: !!teamId,
    staleTime: 1000 * 60 * 60,
  });
}

export function useTeamPalmares(teamId: string) {
  return useQuery({
    queryKey: ['teamPalmares', teamId],
    queryFn: () => fetchTeamPalmares(teamId),
    enabled: !!teamId,
    staleTime: 1000 * 60 * 60,
  });
}

export function useTeamInjuries(teamId: string, activo = true) {
  return useQuery({
    queryKey: ['teamInjuries', teamId],
    queryFn: () => fetchTeamInjuries(teamId),
    enabled: !!teamId && activo,
    staleTime: 1000 * 60 * 30,
  });
}
