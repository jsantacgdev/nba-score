import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { actualizarWidget } from '@/widget';
import { getFavoriteIds, setFavorite, type TipoFavorito } from '@/lib/favorites';

const claveDe = (tipo: TipoFavorito) => ['favorites', tipo];

function useFavoriteIds(tipo: TipoFavorito) {
  return useQuery({
    queryKey: claveDe(tipo),
    queryFn: () => getFavoriteIds(tipo),
    staleTime: Infinity,
  });
}

export function useFavoriteTeamIds() {
  return useFavoriteIds('teams');
}

export function useFavoritePlayerIds() {
  return useFavoriteIds('players');
}

export function useIsFavorite(tipo: TipoFavorito, id: string) {
  const { data } = useFavoriteIds(tipo);
  return (data ?? []).includes(id);
}

export function useToggleFavorite(tipo: TipoFavorito) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, isFavorite }: { id: string; isFavorite: boolean }) =>
      setFavorite(tipo, id, !isFavorite),
    onSuccess: (newList) => {
      queryClient.setQueryData(claveDe(tipo), newList);
      if (tipo === 'teams') void actualizarWidget();
    },
  });
}
