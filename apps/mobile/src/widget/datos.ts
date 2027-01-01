import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchGamesBetween } from '@/lib/api/games';
import { fetchLiveScoreboard } from '@/lib/api/live';
import { cruzarDirecto } from '@/lib/directo';
import { getFavoriteIds } from '@/lib/favorites';
import type { Game } from '@/types/domain';
import { completarLogos, type LogosWidget } from './logos';

const CLAVE = 'widget:partidos';
const HORA = 3_600_000;
const HORAS_ATRAS = 14;
const DIAS_ADELANTE = 7;
const HORAS_EN_JUEGO = 5;
const HORAS_PREVIAS = 5;
const HORAS_JORNADA = 15;
const MAXIMO_PARTIDOS = 15;

type EquipoWidget = { siglas: string; logo?: string; puntos: number };

export type PartidoWidget = {
  id: string;
  estado: Game['status'];
  empieza: number;
  periodo?: number;
  reloj?: string;
  visitante: EquipoWidget;
  local: EquipoWidget;
};

export type DatosWidget = {
  partidos: PartidoWidget[];
  logos: LogosWidget;
  hayFavoritos: boolean;
  actualizado: number;
};

function ordenar(partidos: Game[], ahora: number): Game[] {
  const enJuego = partidos.filter((p) => p.status === 'live');
  const proximos = partidos.filter((p) => p.status === 'scheduled');
  const acabados = partidos.filter((p) => p.status === 'final');
  const siguiente = proximos[0]?.startsAt.getTime() ?? Infinity;
  if (siguiente - ahora >= HORAS_PREVIAS * HORA) return [...enJuego, ...acabados, ...proximos];

  const finJornada = siguiente + HORAS_JORNADA * HORA;
  const jornada = proximos.filter((p) => p.startsAt.getTime() < finJornada);
  return [...enJuego, ...jornada, ...acabados, ...proximos.slice(jornada.length)];
}

async function conMarcadorEnDirecto(partidos: Game[], ahora: number): Promise<Game[]> {
  const puedeEstarEnJuego = partidos.some((p) => {
    const desdeInicio = ahora - p.startsAt.getTime();
    return p.status !== 'final' && desdeInicio > 0 && desdeInicio < HORAS_EN_JUEGO * HORA;
  });
  if (!puedeEstarEnJuego) return partidos;

  try {
    return cruzarDirecto(partidos, await fetchLiveScoreboard());
  } catch {
    return partidos;
  }
}

export async function pedirDatos(): Promise<DatosWidget> {
  const ahora = Date.now();
  const [guardados, favoritos, partidos] = await Promise.all([
    datosGuardados(),
    getFavoriteIds('teams'),
    fetchGamesBetween(
      new Date(ahora - HORAS_ATRAS * HORA),
      new Date(ahora + DIAS_ADELANTE * 24 * HORA),
    ),
  ]);

  const suyos = partidos.filter(
    (p) => favoritos.includes(p.homeTeam.id) || favoritos.includes(p.awayTeam.id),
  );
  const elegidos = ordenar(
    await conMarcadorEnDirecto(favoritos.length > 0 ? suyos : partidos, ahora),
    ahora,
  ).slice(0, MAXIMO_PARTIDOS);

  const datos: DatosWidget = {
    hayFavoritos: favoritos.length > 0,
    actualizado: ahora,
    logos: await completarLogos(
      guardados?.logos ?? {},
      elegidos.flatMap((p) => [p.awayTeam.logoUrl, p.homeTeam.logoUrl]),
    ),
    partidos: elegidos.map((p) => ({
      id: p.id,
      estado: p.status,
      empieza: p.startsAt.getTime(),
      periodo: p.period,
      reloj: p.timeRemaining,
      visitante: {
        siglas: p.awayTeam.abbreviation,
        logo: p.awayTeam.logoUrl,
        puntos: p.scoreAway,
      },
      local: {
        siglas: p.homeTeam.abbreviation,
        logo: p.homeTeam.logoUrl,
        puntos: p.scoreHome,
      },
    })),
  };
  await AsyncStorage.setItem(CLAVE, JSON.stringify(datos));
  return datos;
}

export async function datosGuardados(): Promise<DatosWidget | null> {
  try {
    const guardado = await AsyncStorage.getItem(CLAVE);
    return guardado ? (JSON.parse(guardado) as DatosWidget) : null;
  } catch {
    return null;
  }
}
