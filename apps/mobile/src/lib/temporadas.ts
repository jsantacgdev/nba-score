import { valorLinea } from '@/lib/gameScore';
import type { TemporadaJugador } from '@/types/domain';

/** Partidos por equipo en las temporadas que no llegaron a 82. */
const CALENDARIO: Record<string, number> = {
  '1946-47': 60,
  '1947-48': 48,
  '1948-49': 60,
  '1949-50': 64,
  '1950-51': 68,
  '1951-52': 66,
  '1952-53': 70,
  '1953-54': 72,
  '1954-55': 72,
  '1955-56': 72,
  '1956-57': 72,
  '1957-58': 72,
  '1958-59': 72,
  '1959-60': 75,
  '1960-61': 79,
  '1961-62': 80,
  '1962-63': 80,
  '1963-64': 80,
  '1964-65': 80,
  '1965-66': 80,
  '1966-67': 81,
  '1998-99': 50, // cierre patronal
  '2011-12': 66, // cierre patronal
  '2019-20': 65, // la pandemia la cortó en marzo
  '2020-21': 72,
};

/** Más o menos los puntos que da una canasta, contando los triples. */
const PUNTOS_POR_CANASTA = 2.15;
/** Parte de los puntos que no llega desde el tiro libre. */
const PUNTOS_DE_TIRO = 0.8;

/** Lo que no se ha apuntado siempre, y por tanto puede faltar. */
const CON_HUECOS = ['rebounds', 'steals', 'blocks', 'turnovers'] as const;
type ConHuecos = (typeof CON_HUECOS)[number];

/**
 * Lo que rindió por partido, con la misma valoración que los partidos.
 *
 * De una temporada se guardan medias y porcentajes, pero no los tiros
 * intentados, así que se deducen de sus puntos y su acierto. Sirve para
 * ordenar las temporadas de un jugador, no para enseñar la cifra: comparado
 * con los tiros reales de la NBA, en nueve de cada diez jugadores de 15 o más
 * puntos sale la misma temporada, y en el resto una casi igual de buena.
 *
 * En contados va lo que cuenta de CON_HUECOS: lo demás vale cero.
 */
export function rendimiento(
  t: TemporadaJugador,
  contados: readonly ConHuecos[] = CON_HUECOS,
): number {
  const dato = (campo: ConHuecos) => (contados.includes(campo) ? (t[campo] ?? 0) : 0);
  const canastas = (t.points * PUNTOS_DE_TIRO) / PUNTOS_POR_CANASTA;
  return valorLinea({
    points: t.points,
    rebounds: dato('rebounds'),
    assists: t.assists,
    steals: dato('steals'),
    blocks: dato('blocks'),
    turnovers: dato('turnovers'),
    fgMade: canastas,
    fgAttempted: canastas / Math.max(t.fieldGoalPct, 0.25),
    ftMade: 0,
    ftAttempted: 0,
  });
}

/**
 * Su mejor temporada: la de más rendimiento entre las que jugó al menos medio
 * calendario. Así no gana una en la que se lesionó tras cuatro partidos
 * buenos, ni la que está en marcha hasta que haya bastante que valorar. Si
 * nunca llegó a tanto, aquella en la que más jugó.
 *
 * Solo cuenta lo que se apuntaba en todas ellas. Si no, a Kareem le ganaría
 * una temporada con tapones a otra mejor de cuando no se contaban.
 */
export function mejorTemporada(temporadas: TemporadaJugador[]): TemporadaJugador | null {
  const completas = temporadas.filter((t) => t.gamesPlayed * 2 >= (CALENDARIO[t.season] ?? 82));
  const contados = CON_HUECOS.filter((campo) => completas.every((t) => t[campo] !== null));
  const mejor = (lista: TemporadaJugador[], valor: (t: TemporadaJugador) => number) =>
    lista.reduce<TemporadaJugador | null>((m, t) => (m && valor(m) >= valor(t) ? m : t), null);

  return completas.length > 0
    ? mejor(completas, (t) => rendimiento(t, contados))
    : mejor(temporadas, (t) => t.gamesPlayed);
}

/** Temporadas en las que jugaron los dos, de la más reciente a la más antigua. */
export function temporadasEnComun(a: TemporadaJugador[], b: TemporadaJugador[]): string[] {
  const deB = new Set(b.map((t) => t.season));
  return a
    .map((t) => t.season)
    .filter((s) => deB.has(s))
    .sort((x, y) => y.localeCompare(x));
}
