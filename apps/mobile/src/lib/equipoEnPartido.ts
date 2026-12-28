/** Lo que hace falta de una fila del box score para saber con quién jugó. */
export type FilaPartido = {
  player_id: string;
  is_home: boolean | null;
  minutes: number | null;
  points: number | null;
  plus_minus: number | null;
};

export type EquiposYMarcador = {
  homeTeamId: string;
  awayTeamId: string;
  scoreHome: number;
  scoreAway: number;
};

/** Con más dudosos que estos no se prueban repartos: serían demasiados. */
const MAX_DUDOSOS = 12;

/**
 * Con qué equipo jugó cada uno en un partido. Devuelve jugador -> equipo.
 *
 * El equipo actual del jugador no vale: en un partido de hace años, media
 * plantilla está ya en otro sitio. Por orden de preferencia:
 *
 *   1. "is_home", que en las temporadas pasadas suele venir vacío.
 *   2. Sus equipos de esa temporada, si solo uno de los dos es suyo.
 *   3. El marcador, para los pocos que quedan: los que pasaron por los dos
 *      equipos ese año y los que no constan en ninguno.
 *
 * Quien no llegó a jugar no deja rastro en el marcador: va con su equipo
 * actual si es uno de los dos y, si no, no aparece en el resultado.
 */
export function equiposDelPartido(
  filas: FilaPartido[],
  equiposTemporada: Map<string, Set<string>>,
  equipoActual: Map<string, string | null>,
  partido: EquiposYMarcador,
): Map<string, string> {
  const { homeTeamId, awayTeamId } = partido;
  const equipoDe = new Map<string, string>();
  const dudosos: FilaPartido[] = [];

  for (const fila of filas) {
    if (fila.is_home !== null) {
      equipoDe.set(fila.player_id, fila.is_home ? homeTeamId : awayTeamId);
      continue;
    }
    const suyos = equiposTemporada.get(fila.player_id);
    const [equipo, otro] = [homeTeamId, awayTeamId].filter((t) => suyos?.has(t));
    if (equipo && !otro) equipoDe.set(fila.player_id, equipo);
    else dudosos.push(fila);
  }
  if (dudosos.length === 0) return equipoDe;

  const jugaron = dudosos.filter((f) => f.minutes || f.points || f.plus_minus);
  if (jugaron.length > 0 && jugaron.length <= MAX_DUDOSOS) {
    const reparto = repartoQueCuadra(filas, jugaron, equipoDe, equipoActual, partido);
    for (const [jugador, equipo] of reparto) equipoDe.set(jugador, equipo);
  }

  for (const { player_id } of dudosos) {
    const actual = equipoActual.get(player_id);
    if (equipoDe.has(player_id)) continue;
    if (actual === homeTeamId || actual === awayTeamId) equipoDe.set(player_id, actual);
  }

  return equipoDe;
}

/** Desfase con el marcador, minutos de más y cambios de equipo, por ese orden. */
type Nota = [desfase: number, minutos: number, cambios: number];

function esMejor(a: Nota, b: Nota): boolean {
  return (a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) < 0;
}

/**
 * Prueba todos los repartos de los dudosos y se queda con el que mejor
 * explica el marcador.
 *
 * Los del local suman y los del visitante restan, así que cada cuenta tiene
 * un resultado conocido: los puntos dan la diferencia del marcador; el +/-,
 * diez veces esa diferencia (cinco en pista por equipo, con signo
 * contrario), y los minutos, cero. Los minutos van redondeados y solo
 * desempatan; si aun así hay empate, decide el equipo actual.
 */
function repartoQueCuadra(
  filas: FilaPartido[],
  dudosos: FilaPartido[],
  equipoDe: Map<string, string>,
  equipoActual: Map<string, string | null>,
  { homeTeamId, awayTeamId, scoreHome, scoreAway }: EquiposYMarcador,
): Map<string, string> {
  const diferencia = scoreHome - scoreAway;
  let mejor = new Map<string, string>();
  let mejorNota: Nota | null = null;

  for (let combinacion = 0; combinacion < 2 ** dudosos.length; combinacion++) {
    const reparto = new Map(
      dudosos.map((f, i) => [f.player_id, combinacion & (1 << i) ? homeTeamId : awayTeamId]),
    );

    let puntos = 0;
    let masMenos = 0;
    let minutos = 0;
    for (const f of filas) {
      const equipo = equipoDe.get(f.player_id) ?? reparto.get(f.player_id);
      if (!equipo) continue;
      const signo = equipo === homeTeamId ? 1 : -1;
      puntos += signo * (f.points ?? 0);
      masMenos += signo * (f.plus_minus ?? 0);
      minutos += signo * (f.minutes ?? 0);
    }

    const nota: Nota = [
      Math.abs(puntos - diferencia) + Math.abs(masMenos - 10 * diferencia),
      Math.abs(minutos),
      [...reparto].filter(([jugador, equipo]) => equipoActual.get(jugador) !== equipo).length,
    ];
    if (!mejorNota || esMejor(nota, mejorNota)) {
      mejor = reparto;
      mejorNota = nota;
    }
  }

  return mejor;
}
