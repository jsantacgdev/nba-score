import { useEffect } from 'react';
import { AppState } from 'react-native';
import { checkForUpdateAsync, fetchUpdateAsync, isEnabled, useUpdates } from 'expo-updates';

const MARGEN_MS = 5 * 60 * 1000;

let ultimaBusqueda = 0;

async function buscar(): Promise<void> {
  if (!isEnabled || Date.now() - ultimaBusqueda < MARGEN_MS) return;
  ultimaBusqueda = Date.now();
  try {
    const { isAvailable } = await checkForUpdateAsync();
    if (isAvailable) await fetchUpdateAsync();
  } catch {
    ultimaBusqueda = 0;
  }
}

export function useBuscarActualizacion(): boolean {
  const { isUpdatePending, isStartupProcedureRunning } = useUpdates();

  useEffect(() => {
    if (isUpdatePending || isStartupProcedureRunning) return;

    void buscar();
    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') void buscar();
    });
    return () => suscripcion.remove();
  }, [isUpdatePending, isStartupProcedureRunning]);

  return isUpdatePending;
}
