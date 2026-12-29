import type { Actuacion, Game, GameBoxScoreEntry } from '@/types/domain';
import { addDays, claveDia, startOfDay } from '@/lib/format';

/**
 * Una noche de la NBA vista desde España: de mediodía a mediodía. Empieza
 * con los partidos de media tarde y acaba de madrugada, ya en el día
 * siguiente, así que el día del calendario la partiría en dos. Se nombra
 * por el día en que empieza: "2026-12-28".
 */
const HORA_DE_CORTE = 12;
const HORA = 3_600_000;

/**
 * De los partidos anteriores a 2026-27 la base solo guarda el día en que se
 * jugaron en América, a las 00:00 UTC. Ese día ya es el de su noche.
 */
const CON_HORA_DESDE = Date.UTC(2026, 8, 1);

/** Noche a la que pertenece un partido que empieza a esa hora. */
export function nocheDe(fecha: Date): string {
  if (fecha.getTime() < CON_HORA_DESDE) return fecha.toISOString().slice(0, 10);
  return claveDia(new Date(fecha.getTime() - HORA_DE_CORTE * HORA));
}

/** ¿Es de la última noche ya pasada? También vale por la tarde. */
export function esDeAnoche(fecha: Date): boolean {
  return nocheDe(fecha) === nocheDe(new Date(Date.now() - HORA_DE_CORTE * HORA));
}

/** Medianoche con la que empieza el día de la clave, en hora española. */
export function diaDeNoche(noche: string): Date {
  return startOfDay(new Date(`${noche}T12:00:00Z`));
}

export function limitesDeNoche(noche: string): { inicio: Date; fin: Date } {
  const enUtc = Date.parse(`${noche}T00:00:00Z`);
  if (enUtc < CON_HORA_DESDE) {
    return { inicio: new Date(enUtc), fin: new Date(enUtc + 24 * HORA) };
  }
  const dia = diaDeNoche(noche);
  const mediodia = (d: Date) => new Date(d.getTime() + HORA_DE_CORTE * HORA);
  return { inicio: mediodia(dia), fin: mediodia(addDays(dia, 1)) };
}

/** Diez o más en tres de las cinco categorías. */
export function esTripleDoble(
  l: Pick<GameBoxScoreEntry, 'points' | 'rebounds' | 'assists' | 'steals' | 'blocks'>,
): boolean {
  return [l.points, l.rebounds, l.assists, l.steals, l.blocks].filter((n) => n >= 10).length >= 3;
}

const margen = (g: Game) => Math.abs(g.scoreHome - g.scoreAway);

/**
 * El de menos diferencia. A igualdad, el que más se alargó, y si siguen
 * empatados, el de más puntos.
 */
export function partidoMasIgualado(partidos: Game[]): Game | null {
  const [primero] = [...partidos].sort(
    (a, b) =>
      margen(a) - margen(b) ||
      (b.period ?? 4) - (a.period ?? 4) ||
      b.scoreHome + b.scoreAway - (a.scoreHome + a.scoreAway),
  );
  return primero ?? null;
}

/** "Se decidió por 1 punto, tras la prórroga" */
export function comoSeDecidio(partido: Game): string {
  const puntos = margen(partido);
  const prorrogas = Math.max(0, (partido.period ?? 4) - 4);
  const final =
    prorrogas === 0
      ? ''
      : prorrogas === 1
        ? ', tras la prórroga'
        : `, tras ${prorrogas} prórrogas`;
  return `Se decidió por ${puntos} ${puntos === 1 ? 'punto' : 'puntos'}${final}`;
}

/** De mejor a peor valoración, sin quienes no llegaron a jugar. */
export function ordenarActuaciones(
  partidos: Game[],
  lineas: Map<string, GameBoxScoreEntry[]>,
): Actuacion[] {
  return partidos
    .flatMap((partido) =>
      (lineas.get(partido.id) ?? [])
        .filter((l) => l.minutes > 0 && l.teamId)
        .map((l) => ({ ...l, partido })),
    )
    .sort((a, b) => b.gameScore - a.gameScore || b.points - a.points);
}

/**
 * "33 pts · 5 reb · 4 ast · 7 T3": robos, tapones o triples solo cuando fueron
 * muchos, que es lo que hizo especial ese partido.
 */
export function lineaResumida(
  l: Pick<
    GameBoxScoreEntry,
    'points' | 'rebounds' | 'assists' | 'steals' | 'blocks' | 'fg3Made'
  >,
): string {
  return [
    `${l.points} pts`,
    `${l.rebounds} reb`,
    `${l.assists} ast`,
    l.steals >= 4 ? `${l.steals} rob` : null,
    l.blocks >= 4 ? `${l.blocks} tap` : null,
    l.fg3Made >= 6 ? `${l.fg3Made} T3` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
