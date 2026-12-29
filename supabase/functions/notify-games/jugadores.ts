// Lo que hizo cada jugador, sacado del box score de ESPN.
//
// ESPN no usa los ids de la NBA, así que se cruza por nombre dentro del
// partido. Las reglas son las de la ingesta (sync_players.py): sin acentos,
// puntos ni sufijo, porque ESPN escribe "Bobby Portis" y la NBA "Bobby
// Portis Jr.".

export type Jugador = { id: string; first_name: string; last_name: string; team_id: string | null };

export type LineaEspn = { nombre: string; puntos: number; rebotes: number; asistencias: number };

const SUFIJOS = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'v']);

export function normalizarNombre(nombre: string): string {
  const partes = nombre
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[.'’]/g, '')
    .replace(/-/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  while (partes.length > 2 && SUFIJOS.has(partes.at(-1)!)) partes.pop();
  return partes.join(' ');
}

/** Líneas de quienes jugaron, del "summary" de ESPN. */
// deno-lint-ignore no-explicit-any
export function lineasDeResumen(resumen: any): LineaEspn[] {
  const lineas: LineaEspn[] = [];
  for (const equipo of resumen?.boxscore?.players ?? []) {
    const tabla = equipo?.statistics?.[0];
    const etiquetas: string[] = tabla?.labels ?? [];
    for (const fila of tabla?.athletes ?? []) {
      // Quien no salió a la pista viene sin cifras
      if (fila?.didNotPlay || !fila?.stats?.length) continue;
      const cifra = (etiqueta: string) => Number(fila.stats[etiquetas.indexOf(etiqueta)] ?? 0) || 0;
      lineas.push({
        nombre: normalizarNombre(String(fila?.athlete?.displayName ?? '')),
        puntos: cifra('PTS'),
        rebotes: cifra('REB'),
        asistencias: cifra('AST'),
      });
    }
  }
  return lineas;
}

/** Texto del aviso por jugador: "Bam Adebayo: 26 pts · 10 reb · 6 ast". */
export function textosPorJugador(jugadores: Jugador[], lineas: LineaEspn[]): Map<string, string> {
  const porNombre = new Map(lineas.map((l) => [l.nombre, l]));
  const textos = new Map<string, string>();
  for (const j of jugadores) {
    const nombre = `${j.first_name} ${j.last_name}`;
    const linea = porNombre.get(normalizarNombre(nombre));
    if (!linea) continue;
    textos.set(
      j.id,
      `${nombre}: ${linea.puntos} pts · ${linea.rebotes} reb · ${linea.asistencias} ast`,
    );
  }
  return textos;
}
