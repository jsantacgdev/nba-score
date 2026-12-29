import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useFavoritePlayerIds } from '@/hooks/useFavorites';
import { fetchFavoritePlayers } from '@/lib/api/favoritePlayers';

export function useFavoritePlayers() {
  const { data: ids = [] } = useFavoritePlayerIds();

  return useQuery({
    queryKey: ['favoritePlayers', [...ids].sort()],
    queryFn: () => fetchFavoritePlayers(ids),
    enabled: ids.length > 0,
    staleTime: 1000 * 60 * 5,
    placeholderData: keepPreviousData,
  });
}
