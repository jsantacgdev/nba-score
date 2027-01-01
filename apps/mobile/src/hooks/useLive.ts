import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  fetchDesglosePartido,
  fetchEventoEspn,
  fetchLiveBoxScore,
  fetchLiveGame,
  fetchLiveScoreboard,
  fetchPlayerPeriods,
} from '@/lib/api/live';
import { cruzarDirecto } from '@/lib/directo';
import { fetchStartingLineups } from '@/lib/api/starters';
import type { Game } from '@/types/domain';

const REFRESCO_MARCADOR = 10_000;
const REFRESCO_ESPERA = 60_000;
const REFRESCO_PARTIDO = 10_000;
const REFRESCO_ALINEACION = 60_000;
const REFRESCO_CUARTOS = 90_000;

/** Si la consulta falla se reintenta a este ritmo en vez de rendirse. */
const REFRESCO_TRAS_FALLO = 30_000;

export function useLiveScoreboard(activo = true) {
  return useQuery({
    queryKey: ['liveScoreboard'],
    queryFn: fetchLiveScoreboard,
    enabled: activo,
    refetchInterval: (query) => {
      // Sin datos por un error: hay que seguir intentandolo. Antes esta
      // rama devolvia false y el directo se apagaba para siempre tras el
      // primer fallo de red.
      if (query.state.status === 'error' || !query.state.data) {
        return REFRESCO_TRAS_FALLO;
      }
      const partidos = query.state.data;
      if (partidos.some((g) => g.status === 'live')) return REFRESCO_MARCADOR;
      if (partidos.some((g) => g.status === 'scheduled')) return REFRESCO_ESPERA;
      return REFRESCO_ESPERA;
    },
    refetchIntervalInBackground: false,
    retry: 3,
    retryDelay: (intento) => Math.min(1000 * 2 ** intento, 15_000),
    staleTime: 0,
  });
}

export function useGamesConDirecto(games: Game[] | undefined, activo = true) {
  const { data, dataUpdatedAt } = useLiveScoreboard(activo);

  return useMemo(() => {
    if (!games?.length) return games ?? [];
    if (!data?.length) return games;

    return cruzarDirecto(games, data).map((game, i) =>
      game === games[i] ? game : { ...game, liveUpdatedAt: dataUpdatedAt },
    );
  }, [games, data, dataUpdatedAt]);
}

export function useLiveGame(gameId?: string, activo = true) {
  return useQuery({
    queryKey: ['liveGame', gameId],
    queryFn: () => fetchLiveGame(gameId!),
    enabled: !!gameId && activo,
    refetchInterval: (query) =>
      query.state.data?.status === 'live' ? REFRESCO_PARTIDO : false,
    staleTime: 0,
  });
}

export function useLiveLineup(gameId?: string, activo = true) {
  return useQuery({
    queryKey: ['liveLineup', gameId],
    queryFn: () => fetchLiveGame(gameId!),
    enabled: !!gameId && activo,
    refetchInterval: (query) =>
      query.state.data?.status === 'live' ? REFRESCO_ALINEACION : false,
    staleTime: REFRESCO_ALINEACION,
  });
}

export function usePlayerPeriods(gameId?: string, activo = true) {
  return useQuery({
    queryKey: ['playerPeriods', gameId],
    queryFn: () => fetchPlayerPeriods(gameId!),
    enabled: !!gameId && activo,
    refetchInterval: REFRESCO_CUARTOS,
    staleTime: REFRESCO_CUARTOS,
  });
}

export function useStartingLineups(gameId?: string) {
  return useQuery({
    queryKey: ['startingLineups', gameId],
    queryFn: () => fetchStartingLineups(gameId!),
    enabled: !!gameId,
    staleTime: Infinity,
  });
}

/**
 * Box score en vivo desde ESPN.
 *
 * Hace falta el identificador de ESPN del partido, que sale del marcador
 * en directo: el nuestro es el de la NBA y no vale aqui.
 */
export function useLiveBoxScore(espnEventId?: string, activo = true) {
  return useQuery({
    queryKey: ['liveBoxScore', espnEventId],
    queryFn: () => fetchLiveBoxScore(espnEventId!),
    enabled: !!espnEventId && activo,
    refetchInterval: (query) =>
      query.state.status === 'error' || !query.state.data
        ? REFRESCO_TRAS_FALLO
        : REFRESCO_PARTIDO,
    retry: 3,
    retryDelay: (intento) => Math.min(1000 * 2 ** intento, 15_000),
    staleTime: 0,
  });
}

export function useEventoEspn(game?: Game, yaConocido?: string, activo = true) {
  return useQuery({
    queryKey: ['eventoEspn', game?.id],
    queryFn: () =>
      fetchEventoEspn(game!.startsAt, game!.homeTeam.abbreviation, game!.awayTeam.abbreviation),
    enabled: !!game && !yaConocido && activo,
    staleTime: Infinity,
  });
}

/** Estadisticas de jugadores y equipos cuarto a cuarto, en una sola peticion. */
export function useDesglosePartido(eventId?: string, activo = true) {
  return useQuery({
    queryKey: ['desglosePartido', eventId],
    queryFn: () => fetchDesglosePartido(eventId!),
    enabled: !!eventId && activo,
    refetchInterval: (query) => (query.state.data ? REFRESCO_PARTIDO : REFRESCO_TRAS_FALLO),
    staleTime: REFRESCO_PARTIDO,
  });
}
