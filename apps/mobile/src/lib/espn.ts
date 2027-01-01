/**
 * Lo que hay que saber de los datos de ESPN para leerlos: como abrevia los
 * equipos y cuanto vale cada tiro.
 */

/**
 * ESPN abrevia nueve equipos de otra forma que la NBA.
 *
 * Importa porque sus identificadores de partido son suyos y no se parecen
 * a los de la NBA, asi que los partidos se cruzan por equipos y fecha.
 */
const ABREVIATURAS_ESPN: Record<string, string> = {
  GS: 'GSW',
  NJ: 'BKN',
  NO: 'NOP',
  NY: 'NYK',
  SA: 'SAS',
  SEA: 'OKC',
  UTAH: 'UTA',
  VAN: 'MEM',
  WSH: 'WAS',
};

export function abreviatura(valor?: string): string {
  const limpia = String(valor ?? '').toUpperCase();
  return ABREVIATURAS_ESPN[limpia] ?? limpia;
}

/** El aro en la pista de ESPN, que mide 50 pies de ancho. */
const ARO_X = 25;

/** Distancias de la linea de tres, en pies: el arco y las esquinas. */
const ARCO = 23.75;
const ESQUINA = 22;
const FONDO_ESQUINA = 9;

/**
 * Puntos que valia un tiro, entrara o no.
 *
 * Ningun dato de ESPN es fiable siempre: de 2012 a 2019 scoreValue da los
 * triples como canastas de dos, y en 2021-22 pointsAttempted viene a cero.
 * El que falla se queda corto, asi que vale el mayor. Muchos fallados de
 * antes de 2012 y casi todos los de 2021-22 no traen ninguno de los dos:
 * salen del texto y, como no siempre dice si era un triple, de donde se
 * tiro.
 */
export function valorDelTiro(jugada: any): number {
  const valor = Math.max(Number(jugada?.pointsAttempted ?? 0), Number(jugada?.scoreValue ?? 0));
  if (valor) return valor;

  if (/free throw/i.test(jugada?.type?.text ?? '')) return 1;
  if (/three/i.test(jugada?.text ?? '')) return 3;

  // Sin posicion, ESPN manda un numero negativo enorme
  const x = Number(jugada?.coordinate?.x ?? NaN);
  const y = Number(jugada?.coordinate?.y ?? NaN);
  if (!(Math.abs(x) < 100 && Math.abs(y) < 100)) return 2;
  const lado = Math.abs(x - ARO_X);
  return Math.hypot(lado, y) >= ARCO || (lado >= ESQUINA && y <= FONDO_ESQUINA) ? 3 : 2;
}
