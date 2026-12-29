import type { Hito, LineaCarrera, PlayerCareerEntry, Racha } from '@/types/domain';
import { esTripleDoble } from '@/lib/noche';

/**
 * Rachas e hitos de un jugador, calculados con sus partidos uno a uno.
 *
 * Los totales son de liga regular, que es como cuenta la NBA los "10.000
 * puntos". Las rachas miran la temporada en curso, playoffs incluidos.
 */

/** Tipo de partido: lo dicen las tres primeras cifras del id de la NBA. */
const tipoDe = (gameId: string) => gameId.slice(0, 3);
const REGULAR = '002';
const NO_OFICIALES = new Set(['001', '003']); // pretemporada y All-Star

const DIA = 24 * 3_600_000;
/** Pasado este tiempo sin jugar, una racha ya no es noticia. */
const DIAS_RACHA_VIVA = 30;
const DIAS_RECIENTE = 14;

const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

/** 1239 → "1.239" */
export function miles(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

// ---------------------------------------------------------------- Rachas

type Marca = {
  categoria: string;
  /** Partidos seguidos a partir de los que merece contarse. */
  minimo: number;
  cumple: (l: LineaCarrera) => boolean;
  texto: string;
  /** Lo que se promedia en la segunda línea. */
  media?: { de: (l: LineaCarrera) => number; unidad: string };
  /** Si su media en la racha pasa de aquí, el corte se le queda pequeño. */
  mediaMaxima?: number;
};

const dobles = (l: LineaCarrera) =>
  [l.points, l.rebounds, l.assists, l.steals, l.blocks].filter((n) => n >= 10).length;

const puntos = (corte: number, minimo: number): Marca => ({
  categoria: 'puntos',
  minimo,
  cumple: (l) => l.points >= corte,
  texto: `con ${corte} puntos o más`,
  media: { de: (l) => l.points, unidad: 'puntos' },
  // Diez puntos seguidos no son noticia en quien promedia treinta
  mediaMaxima: corte / 0.6,
});
const rebotes = (corte: number, minimo: number): Marca => ({
  categoria: 'rebotes',
  minimo,
  cumple: (l) => l.rebounds >= corte,
  texto: `con ${corte} rebotes o más`,
  media: { de: (l) => l.rebounds, unidad: 'rebotes' },
});
const asistencias = (corte: number, minimo: number): Marca => ({
  categoria: 'asistencias',
  minimo,
  cumple: (l) => l.assists >= corte,
  texto: `con ${corte} asistencias o más`,
  media: { de: (l) => l.assists, unidad: 'asistencias' },
});
const triples = (corte: number, minimo: number): Marca => ({
  categoria: 'triples',
  minimo,
  cumple: (l) => l.threes >= corte,
  texto: corte === 1 ? 'con algún triple' : `con ${corte} triples o más`,
  media: { de: (l) => l.threes, unidad: 'triples' },
});

// Dentro de cada categoría, de la más difícil a la más fácil
const MARCAS: Marca[] = [
  puntos(50, 2),
  puntos(40, 2),
  puntos(35, 3),
  puntos(30, 3),
  puntos(25, 5),
  puntos(20, 8),
  puntos(15, 15),
  puntos(10, 25),
  { categoria: 'dobles', minimo: 2, cumple: esTripleDoble, texto: 'con triple-doble' },
  { categoria: 'dobles', minimo: 5, cumple: (l) => dobles(l) >= 2, texto: 'con doble-doble' },
  rebotes(15, 3),
  rebotes(10, 6),
  asistencias(15, 2),
  asistencias(10, 4),
  triples(5, 3),
  triples(3, 7),
  triples(1, 30),
  {
    categoria: 'tapones',
    minimo: 3,
    cumple: (l) => l.blocks >= 3,
    texto: 'con 3 tapones o más',
    media: { de: (l) => l.blocks, unidad: 'tapones' },
  },
  {
    categoria: 'robos',
    minimo: 3,
    cumple: (l) => l.steals >= 3,
    texto: 'con 3 robos o más',
    media: { de: (l) => l.steals, unidad: 'robos' },
  },
];

const MAX_RACHAS = 3;

/** De todas las rachas vivas, las que más se pasan de lo que ya es noticia. */
export function rachasActivas(lineas: LineaCarrera[], ahora = new Date()): Racha[] {
  const oficiales = delMasReciente(lineas).filter((l) => !NO_OFICIALES.has(tipoDe(l.gameId)));
  const ultimo = oficiales[0];
  if (!ultimo || ahora.getTime() - ultimo.date.getTime() > DIAS_RACHA_VIVA * DIA) return [];

  const temporada = oficiales.filter((l) => l.season === ultimo.season);
  const porCategoria = new Map<string, Racha & { peso: number }>();

  for (const marca of MARCAS) {
    const corte = temporada.findIndex((l) => !marca.cumple(l));
    const racha = corte === -1 ? temporada : temporada.slice(0, corte);
    if (racha.length < marca.minimo) continue;

    const media = marca.media
      ? racha.reduce((suma, l) => suma + marca.media!.de(l), 0) / racha.length
      : 0;
    if (media > (marca.mediaMaxima ?? Infinity)) continue;

    const peso = racha.length / marca.minimo;
    if (peso <= (porCategoria.get(marca.categoria)?.peso ?? 0)) continue;
    porCategoria.set(marca.categoria, {
      categoria: marca.categoria,
      partidos: racha.length,
      texto: `${racha.length} partidos seguidos ${marca.texto}`,
      desde: racha.at(-1)!.date,
      media: marca.media ? { valor: media, unidad: marca.media.unidad } : undefined,
      peso,
    });
  }

  // Un doble-doble ya cuenta los rebotes o las asistencias que lo forman
  const deDobles = porCategoria.get('dobles')?.partidos ?? 0;
  for (const c of ['rebotes', 'asistencias']) {
    const racha = porCategoria.get(c);
    if (racha && racha.partidos <= deDobles) porCategoria.delete(c);
  }

  return [...porCategoria.values()]
    .sort((a, b) => b.peso - a.peso)
    .slice(0, MAX_RACHAS)
    .map(({ peso: _, ...racha }) => racha);
}

function delMasReciente(lineas: LineaCarrera[]): LineaCarrera[] {
  return [...lineas].sort(
    (a, b) => b.date.getTime() - a.date.getTime() || b.gameId.localeCompare(a.gameId),
  );
}

// ----------------------------------------------------------------- Hitos

type Total = {
  de: (l: LineaCarrera) => number;
  /** Media de la temporada, para los años sin partidos en la base. */
  media?: (c: PlayerCareerEntry) => number | null;
  /** Cada cuántos hay un número redondo. */
  paso: number;
  uno: string;
  varios: string;
  femenino?: boolean;
};

const TOTALES: Total[] = [
  { de: (l) => l.points, media: (c) => c.points, paso: 1000, uno: 'punto', varios: 'puntos' },
  { de: (l) => l.rebounds, media: (c) => c.rebounds, paso: 1000, uno: 'rebote', varios: 'rebotes' },
  {
    de: (l) => l.assists,
    media: (c) => c.assists,
    paso: 1000,
    uno: 'asistencia',
    varios: 'asistencias',
    femenino: true,
  },
  { de: (l) => l.threes, paso: 500, uno: 'triple', varios: 'triples' },
  { de: (l) => l.steals, media: (c) => c.steals, paso: 500, uno: 'robo', varios: 'robos' },
  { de: (l) => l.blocks, media: (c) => c.blocks, paso: 500, uno: 'tapón', varios: 'tapones' },
  { de: () => 1, media: () => 1, paso: 100, uno: 'partido', varios: 'partidos' },
  {
    de: (l) => (esTripleDoble(l) ? 1 : 0),
    paso: 25,
    uno: 'triple-doble',
    varios: 'triples-dobles',
  },
];

/** Un hito a más partidos que estos queda lejos para anunciarlo. */
const PARTIDOS_CERCA = 7;
const PARTIDOS_RITMO = 40;
const MAX_HITOS = 4;

/**
 * Números redondos que acaba de alcanzar o que tiene a pocos partidos, y
 * récords personales recientes.
 *
 * La base trae los partidos desde 2009-10. De quien debutó antes, esas
 * temporadas salen de su media con un decimal, así que su total es
 * aproximado: se dice "unos" y no se anuncia nada dentro del margen.
 */
export function hitosDe(
  lineas: LineaCarrera[],
  carrera: PlayerCareerEntry[],
  ahora = new Date(),
): Hito[] {
  const orden = delMasReciente(lineas);
  const regulares = orden.filter((l) => tipoDe(l.gameId) === REGULAR);
  const ultimo = orden.find((l) => !NO_OFICIALES.has(tipoDe(l.gameId)));
  if (!ultimo || ahora.getTime() - ultimo.date.getTime() > DIAS_RACHA_VIVA * DIA) return [];

  const conPartidos = new Set(lineas.map((l) => l.season));
  // Un traspasado tiene una fila por equipo esa temporada. Si no hay desglose,
  // todas repiten el total del año, que solo se cuenta una vez.
  const vistas = new Set<string>();
  const sinPartidos = carrera.filter((c) => {
    const clave = `${c.season}|${c.gamesPlayed}|${c.points}|${c.rebounds}|${c.assists}`;
    if (conPartidos.has(c.season) || !c.gamesPlayed || vistas.has(clave)) return false;
    vistas.add(clave);
    return true;
  });
  const reciente = (l: LineaCarrera) =>
    ahora.getTime() - l.date.getTime() <= DIAS_RECIENTE * DIA;

  const alcanzados: Hito[] = [];
  const cercanos: (Hito & { partidos: number })[] = [];

  for (const total of TOTALES) {
    if (sinPartidos.length > 0 && !total.media) continue;

    const previo = sinPartidos.reduce(
      (suma, c) => suma + (total.media?.(c) ?? 0) * (c.gamesPlayed ?? 0),
      0,
    );
    // Los partidos jugados son un número exacto; las medias, no
    const margen =
      total.uno === 'partido'
        ? 0
        : Math.ceil(sinPartidos.reduce((suma, c) => suma + 0.05 * (c.gamesPlayed ?? 0), 0));
    const acumulado = Math.round(previo + regulares.reduce((suma, l) => suma + total.de(l), 0));
    const articulo = total.femenino ? 'las' : 'los';

    // Hacia atrás desde hoy: ¿en qué partido cruzó el último número redondo?
    const cruzado = Math.floor(acumulado / total.paso) * total.paso;
    if (cruzado > 0 && margen === 0) {
      let antes = acumulado;
      for (const l of regulares) {
        if (!reciente(l)) break;
        antes -= total.de(l);
        if (antes >= cruzado) continue;
        alcanzados.push({
          tipo: 'alcanzado',
          texto: `Llegó a ${articulo} ${miles(cruzado)} ${total.varios}`,
          date: l.date,
          opponentAbbreviation: l.opponentAbbreviation,
          gameId: l.gameId,
        });
        break;
      }
    }

    const siguiente = cruzado + total.paso;
    const faltan = siguiente - acumulado;
    const muestra = regulares.slice(0, PARTIDOS_RITMO);
    const ritmo = muestra.reduce((suma, l) => suma + total.de(l), 0) / (muestra.length || 1);
    const partidos = ritmo > 0 ? Math.ceil(faltan / ritmo) : Infinity;
    // El margen también puede haber dejado atrás el número anterior
    if (partidos > PARTIDOS_CERCA || faltan <= margen) continue;

    const cuantos = `${margen > 0 ? `${plural(faltan, 'un', 'unos')} ` : ''}${miles(faltan)}`;
    cercanos.push({
      tipo: 'cerca',
      texto: `A ${cuantos} ${plural(faltan, total.uno, total.varios)} de ${articulo} ${miles(siguiente)}`,
      detalle:
        total.uno === 'partido'
          ? undefined
          : partidos === 1
            ? 'A su ritmo, puede caer en el próximo partido'
            : `A su ritmo, en unos ${partidos} partidos`,
      partidos,
    });
  }

  return [
    ...recordsRecientes(orden, sinPartidos.length === 0, reciente),
    ...alcanzados.sort((a, b) => b.date!.getTime() - a.date!.getTime()),
    ...cercanos.sort((a, b) => a.partidos - b.partidos).map(({ partidos: _, ...hito }) => hito),
  ].slice(0, MAX_HITOS);
}

const RECORDS = [
  { de: (l: LineaCarrera) => l.points, minimo: 20, unidad: 'puntos' },
  { de: (l: LineaCarrera) => l.rebounds, minimo: 10, unidad: 'rebotes' },
  { de: (l: LineaCarrera) => l.assists, minimo: 10, unidad: 'asistencias' },
  { de: (l: LineaCarrera) => l.threes, minimo: 5, unidad: 'triples' },
];
/** Antes de esto cada partido bueno de un novato es su récord. */
const PARTIDOS_PARA_RECORD = 40;

/** Marcas personales batidas (no igualadas) en los últimos días. */
function recordsRecientes(
  orden: LineaCarrera[],
  completa: boolean,
  reciente: (l: LineaCarrera) => boolean,
): Hito[] {
  const oficiales = orden.filter((l) => !NO_OFICIALES.has(tipoDe(l.gameId)));
  const nuevos = oficiales.filter(reciente);
  const previos = oficiales.slice(nuevos.length);
  // Sin toda la carrera no se sabe si es récord
  if (!completa || previos.length < PARTIDOS_PARA_RECORD) return [];

  return RECORDS.flatMap(({ de, minimo, unidad }) => {
    const marca = Math.max(...previos.map(de));
    const mejor = nuevos.reduce<LineaCarrera | null>(
      (m, l) => (de(l) > (m ? de(m) : marca) ? l : m),
      null,
    );
    if (!mejor || de(mejor) < minimo) return [];
    return [
      {
        tipo: 'record' as const,
        texto: `Récord de su carrera: ${de(mejor)} ${unidad}`,
        date: mejor.date,
        opponentAbbreviation: mejor.opponentAbbreviation,
        gameId: mejor.gameId,
      },
    ];
  });
}
