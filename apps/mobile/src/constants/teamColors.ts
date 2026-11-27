// Color de cada franquicia para acentos (franjas y brillos de las tarjetas).
//
// Se parte del color oficial más reconocible de cada equipo. Muchos son
// azules marino o negros que desaparecen sobre el fondo de la app, así que
// teamColor() los aclara hasta una luminosidad mínima sin cambiar el tono.

const OFICIAL: Record<string, string> = {
  ATL: '#E03A3E',
  BOS: '#007A33',
  BKN: '#000000',
  CHA: '#00788C',
  CHI: '#CE1141',
  CLE: '#860038',
  DAL: '#0064B1',
  DEN: '#FEC524',
  DET: '#C8102E',
  GSW: '#1D428A',
  HOU: '#CE1141',
  IND: '#FDBB30',
  LAC: '#C8102E',
  LAL: '#552583',
  MEM: '#5D76A9',
  MIA: '#98002E',
  MIL: '#00471B',
  MIN: '#236192',
  NOP: '#0C2340',
  NYK: '#F58426',
  OKC: '#007AC1',
  ORL: '#0077C0',
  PHI: '#006BB6',
  PHX: '#E56020',
  POR: '#E03A3E',
  SAC: '#5A2D81',
  SAS: '#C4CED4',
  TOR: '#CE1141',
  UTA: '#6A2C91',
  WAS: '#E31837',
};

/** Abreviaturas alternativas (ESPN y otras fuentes) a la oficial de la NBA. */
const ALIAS: Record<string, string> = {
  BRK: 'BKN',
  CHO: 'CHA',
  GS: 'GSW',
  NO: 'NOP',
  NY: 'NYK',
  PHO: 'PHX',
  SA: 'SAS',
  UTAH: 'UTA',
  WSH: 'WAS',
};

const NEUTRO = '#8A8F99';
const LUMINOSIDAD_MINIMA = 0.42;

function hexAHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslAHex(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

const cache = new Map<string, string>();

/** Color del equipo, legible sobre el fondo oscuro de la app. */
export function teamColor(abbreviation: string | undefined): string {
  const clave = (abbreviation ?? '').toUpperCase();
  const cacheado = cache.get(clave);
  if (cacheado) return cacheado;

  const oficial = OFICIAL[ALIAS[clave] ?? clave];
  let color = NEUTRO;
  if (oficial) {
    const [h, s, l] = hexAHsl(oficial);
    color = l >= LUMINOSIDAD_MINIMA ? oficial : hslAHex(h, s, LUMINOSIDAD_MINIMA);
  }
  cache.set(clave, color);
  return color;
}

/** Gris claro para el visitante cuando su color choca con el del local. */
const NEUTRO_CLARO = '#A9ADB6';
const DISTANCIA_MINIMA = 110;

function distancia(a: string, b: string): number {
  const na = parseInt(a.slice(1), 16);
  const nb = parseInt(b.slice(1), 16);
  const dr = ((na >> 16) & 255) - ((nb >> 16) & 255);
  const dg = ((na >> 8) & 255) - ((nb >> 8) & 255);
  const db = (na & 255) - (nb & 255);
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Colores de dos equipos que comparten una barra (probabilidad, balance).
 * Bulls y Rockets son los dos rojos: si se parecen demasiado, el visitante
 * pasa a gris para que la barra se pueda leer.
 */
export function coloresEnfrentados(
  visitante: string | undefined,
  local: string | undefined,
): { visitante: string; local: string } {
  const colorVisitante = teamColor(visitante);
  const colorLocal = teamColor(local);
  return {
    visitante:
      distancia(colorVisitante, colorLocal) < DISTANCIA_MINIMA ? NEUTRO_CLARO : colorVisitante,
    local: colorLocal,
  };
}

/** '#RRGGBB' + opacidad → 'rgba(...)'. */
export function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
