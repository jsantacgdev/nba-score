import type { LeaderEntry, RookieOdds } from '@/types/domain';

/** Probabilidad que implica una cuota americana: "+120" da 0,45 y "-150", 0,6. */
export function probabilidadDeCuota(cuota: string): number {
  const n = Number(cuota.replace('+', ''));
  if (!Number.isFinite(n) || n === 0) return 0;
  return n > 0 ? 100 / (n + 100) : -n / (-n + 100);
}

/**
 * Las probabilidades de todas las cuotas de un mercado suman más de 1: lo
 * que sobra es el margen de la casa. Se reparten en proporción para que
 * sumen 1 y se puedan leer como el reparto real de opciones.
 */
export function probabilidadesSinMargen(cuotas: string[]): number[] {
  const brutas = cuotas.map(probabilidadDeCuota);
  const total = brutas.reduce((suma, p) => suma + p, 0);
  return brutas.map((p) => (total > 0 ? p / total : 0));
}

/** "45%", y "<1%" para los que casi no tienen opciones. */
export function porcentaje(probabilidad: number): string {
  if (probabilidad < 0.01) return '<1%';
  return `${Math.round(probabilidad * 100)}%`;
}

/**
 * Nombre sin acentos, puntuación ni sufijo (Jr., III), para cruzar los
 * jugadores de ESPN con los nuestros: ESPN no usa los identificadores de
 * la NBA.
 */
function clave(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/ (jr|sr|ii|iii|iv|v)$/, '');
}

export type Favorito = {
  odds: RookieOdds;
  /** Sus números con nosotros. Falta si aún no ha debutado. */
  rookie?: LeaderEntry;
};

/**
 * Separa a los rookies con cuota, en el orden de las cuotas, del resto, que
 * mantiene el orden que traía (por puntos). Un favorito que aún no ha
 * jugado sale igual, con lo que da ESPN.
 */
export function carreraRookies(
  rookies: LeaderEntry[],
  cuotas: RookieOdds[],
): { favoritos: Favorito[]; resto: LeaderEntry[] } {
  const porNombre = new Map(rookies.map((r) => [clave(r.playerName), r]));
  const conCuota = new Set<string>();

  const favoritos = cuotas.map((odds) => {
    const rookie = porNombre.get(clave(odds.name));
    if (rookie) conCuota.add(rookie.playerId);
    return { odds, rookie };
  });

  return { favoritos, resto: rookies.filter((r) => !conCuota.has(r.playerId)) };
}
