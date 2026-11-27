/**
 * La NBA publica a veces la misma operación dos veces, con el texto
 * retocado: "waived forward Tre'Von Spillers" y "waived  Tre'Von Spillers".
 * El sincronizador identifica cada fila por un hash que incluye ese texto,
 * así que guarda las dos. Las dos comparten el identificador de operación
 * de la NBA (deal_id), que es lo que se usa aquí para quedarse con una.
 *
 * Es un parche de lectura: el arreglo de fondo está en el sincronizador
 * (services/ingestion/src/clients/nba_movement.py) y en limpiar la tabla.
 */
export function sinRepetidos<T>(filas: T[], clave: (fila: T) => string | null): T[] {
  const vistas = new Set<string>();
  return filas.filter((fila) => {
    const k = clave(fila);
    // Sin clave fiable no se puede saber si es repetida: se deja
    if (k === null) return true;
    if (vistas.has(k)) return false;
    vistas.add(k);
    return true;
  });
}
