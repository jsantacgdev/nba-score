import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { colors } from '@/constants/theme';
import { supabase } from '@/lib/supabase';

/**
 * Avisos de inicio y final de los partidos de los equipos favoritos, y del
 * final de los de los jugadores favoritos, con lo que han hecho.
 *
 * Los manda el servidor (función notify-games) por push, porque el final
 * de un partido no se puede programar en el móvil: no se sabe cuándo
 * acaba. La app solo da su token y a qué equipos y jugadores sigue.
 */

const CLAVE_ACTIVAS = 'notifications:enabled';

// Debe coincidir con CANAL en supabase/functions/notify-games
const CANAL = 'avisos';

// Canal de la versión que programaba avisos en el móvil. Se creó con
// importancia normal y Android no deja subirla, de ahí el canal nuevo.
const CANAL_VIEJO = 'partidos';

/** En la web no hay push: allí no se ofrecen los avisos. */
export const avisosDisponibles = Platform.OS === 'android';

export async function notificacionesActivadas(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(CLAVE_ACTIVAS)) === '1';
  } catch {
    return false;
  }
}

export async function guardarActivadas(activas: boolean): Promise<void> {
  await AsyncStorage.setItem(CLAVE_ACTIVAS, activas ? '1' : '0');
}

export async function pedirPermiso(): Promise<boolean> {
  const actual = await Notifications.getPermissionsAsync();
  if (actual.granted) return true;
  if (!actual.canAskAgain) return false;

  const pedido = await Notifications.requestPermissionsAsync();
  return pedido.granted;
}

export async function prepararCanal(): Promise<void> {
  if (Platform.OS !== 'android') return;

  // HIGH para que salga como aviso flotante y no solo en la barra
  await Notifications.setNotificationChannelAsync(CANAL, {
    name: 'Favoritos',
    description: 'Partidos, traspasos y bajas de tus equipos y jugadores favoritos',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: colors.primary,
  });
}

/**
 * Quita lo que dejó la versión anterior: los avisos de "30 minutos antes"
 * que programaba en el móvil y su canal. Ahora todo llega por push, así
 * que no debe quedar ninguno programado.
 */
export async function limpiarAvisosLocales(): Promise<void> {
  if (!avisosDisponibles) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.deleteNotificationChannelAsync(CANAL_VIEJO);
}

async function tokenPush(): Promise<string> {
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  return data;
}

export type Seguidos = { teamIds: string[]; playerIds: string[] };

/** Le dice al servidor a quién sigue este móvil y si quiere avisos. */
export async function registrarEnServidor(
  { teamIds, playerIds }: Seguidos,
  activas: boolean,
): Promise<void> {
  if (!avisosDisponibles) return;

  const token = await tokenPush();
  const { error } = await supabase.rpc('register_push_device', {
    p_token: token,
    p_team_ids: teamIds,
    p_enabled: activas,
    p_player_ids: playerIds,
  });
  if (error) throw new Error(error.message);
}
