import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchNochesVecinas, fetchResumenNoche, fetchUltimaNoche } from '@/lib/api/noche';

/** La última noche con partidos acabados, para cuando no se pide ninguna. */
export function useUltimaNoche(enabled: boolean) {
  return useQuery({
    queryKey: ['noche', 'ultima'],
    queryFn: fetchUltimaNoche,
    enabled,
  });
}

export function useResumenNoche(noche: string | null | undefined) {
  return useQuery({
    queryKey: ['noche', 'resumen', noche],
    queryFn: () => fetchResumenNoche(noche!),
    enabled: !!noche,
    staleTime: 1000 * 60 * 5,
    placeholderData: keepPreviousData,
    // Mientras quede algún partido el resumen está a medias
    refetchInterval: (query) => (query.state.data?.pendientes ? 1000 * 60 * 2 : false),
  });
}

export function useNochesVecinas(noche: string | null | undefined) {
  return useQuery({
    queryKey: ['noche', 'vecinas', noche],
    queryFn: () => fetchNochesVecinas(noche!),
    enabled: !!noche,
    staleTime: 1000 * 60 * 5,
  });
}
