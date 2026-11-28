/**
 * La NBA retoca a veces una operación ya publicada: "waived forward
 * Tre'Von Spillers" pasa a "waived  Tre'Von Spillers". Antes el
 * sincronizador sacaba el id de un hash con ese texto y guardaba las dos.
 *
 * Desde noviembre de 2026 el id es estable y sync_transactions borra las
 * versiones viejas (services/ingestion/src/clients/nba_movement.py), así
 * que la tabla ya no debería tener repetidas. Esto queda de red: si se
 * cuela alguna, las dos comparten el identificador de operación de la NBA
 * (deal_id), que es lo que se usa aquí para quedarse con una.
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
