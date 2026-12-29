import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  avisosDisponibles,
  guardarActivadas,
  limpiarAvisosLocales,
  notificacionesActivadas,
  pedirPermiso,
  prepararCanal,
  registrarEnServidor,
} from '@/lib/notifications';
import { useFavoritePlayerIds, useFavoriteTeamIds } from '@/hooks/useFavorites';

const CLAVE_ACTIVAS = ['notificationsEnabled'];

export function useNotificationsEnabled() {
  return useQuery({
    queryKey: CLAVE_ACTIVAS,
    queryFn: notificacionesActivadas,
    staleTime: Infinity,
  });
}

export function useToggleNotifications() {
  const queryClient = useQueryClient();
  const { data: teamIds = [] } = useFavoriteTeamIds();
  const { data: playerIds = [] } = useFavoritePlayerIds();
  const seguidos = { teamIds, playerIds };

  return useMutation({
    mutationFn: async (activar: boolean) => {
      if (!activar) {
        // Aunque el servidor no conteste, en el móvil quedan apagados
        await guardarActivadas(false);
        await registrarEnServidor(seguidos, false).catch(() => {});
        return { activadas: false };
      }

      const concedido = await pedirPermiso();
      if (!concedido) return { activadas: false, denegado: true };

      await prepararCanal();
      // Solo se marcan como activos si el servidor ya tiene el token
      await registrarEnServidor(seguidos, true);
      await guardarActivadas(true);
      return { activadas: true };
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: CLAVE_ACTIVAS });
    },
  });
}

/**
 * Mantiene al servidor al día: al abrir la app (el token puede cambiar)
 * y cada vez que cambian los favoritos. Va en la raíz para que marcar
 * una estrella en cualquier pantalla cuente.
 */
export function useSyncPushRegistration() {
  const { data: activas = false } = useNotificationsEnabled();
  const { data: teamIds } = useFavoriteTeamIds();
  const { data: playerIds } = useFavoritePlayerIds();

  const cargados = !!teamIds && !!playerIds;
  const clave = [teamIds, playerIds].map((ids) => [...(ids ?? [])].sort().join(',')).join('|');

  useEffect(() => {
    limpiarAvisosLocales().catch(() => {});
  }, []);

  useEffect(() => {
    if (!avisosDisponibles || !activas || !teamIds || !playerIds) return;
    // El canal también, por si se activaron con la versión anterior
    prepararCanal()
      .then(() => registrarEnServidor({ teamIds, playerIds }, true))
      .catch((error) => {
        console.warn('No se pudo registrar el móvil para los avisos:', error);
      });
  }, [activas, cargados, clave]);
}
