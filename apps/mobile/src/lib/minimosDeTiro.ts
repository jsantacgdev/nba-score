import type { LeaderEntry, LeaderStat, ShootingPctStat } from '@/types/domain';

type CampoDeTiro = 'fgMade' | 'fgAttempted' | 'fg3Made' | 'ftMade' | 'ftAttempted';

type Minimo = {
  desde: string;
  campo: CampoDeTiro | 'tirosReales';
  tiros: number;
  porPartido?: boolean;
};

const PARTIDOS_COMPLETOS = 82;
const PESO_TIRO_LIBRE = 0.44;

const MINIMOS: Record<ShootingPctStat, Minimo[]> = {
  fieldGoalPct: [
    { desde: '1974-75', campo: 'fgMade', tiros: 300, porPartido: true },
    { desde: '1972-73', campo: 'fgAttempted', tiros: 560 },
    { desde: '1969-70', campo: 'fgAttempted', tiros: 700 },
    { desde: '1968-69', campo: 'fgMade', tiros: 230 },
    { desde: '1966-67', campo: 'fgMade', tiros: 220 },
    { desde: '1965-66', campo: 'fgMade', tiros: 210 },
    { desde: '1964-65', campo: 'fgMade', tiros: 220 },
    { desde: '1962-63', campo: 'fgMade', tiros: 210 },
    { desde: '1960-61', campo: 'fgMade', tiros: 200 },
    { desde: '1959-60', campo: 'fgMade', tiros: 190 },
    { desde: '1955-56', campo: 'fgMade', tiros: 230 },
    { desde: '1951-52', campo: 'fgMade', tiros: 210 },
    { desde: '1946-47', campo: 'fgMade', tiros: 200 },
  ],
  threePointPct: [
    { desde: '2013-14', campo: 'fg3Made', tiros: 82, porPartido: true },
    { desde: '1997-98', campo: 'fg3Made', tiros: 55, porPartido: true },
    { desde: '1994-95', campo: 'fg3Made', tiros: 82, porPartido: true },
    { desde: '1990-91', campo: 'fg3Made', tiros: 50, porPartido: true },
    { desde: '1979-80', campo: 'fg3Made', tiros: 25, porPartido: true },
  ],
  freeThrowPct: [
    { desde: '1974-75', campo: 'ftMade', tiros: 125, porPartido: true },
    { desde: '1972-73', campo: 'ftAttempted', tiros: 160 },
    { desde: '1969-70', campo: 'ftAttempted', tiros: 350 },
    { desde: '1968-69', campo: 'ftMade', tiros: 230 },
    { desde: '1966-67', campo: 'ftMade', tiros: 220 },
    { desde: '1962-63', campo: 'ftMade', tiros: 210 },
    { desde: '1960-61', campo: 'ftMade', tiros: 200 },
    { desde: '1959-60', campo: 'ftMade', tiros: 185 },
    { desde: '1955-56', campo: 'ftMade', tiros: 190 },
    { desde: '1951-52', campo: 'ftMade', tiros: 180 },
    { desde: '1949-50', campo: 'ftMade', tiros: 170 },
    { desde: '1948-49', campo: 'ftMade', tiros: 150 },
    { desde: '1946-47', campo: 'ftMade', tiros: 125 },
  ],
  trueShootingPct: [
    { desde: '1967-68', campo: 'tirosReales', tiros: 500, porPartido: true },
    { desde: '1966-67', campo: 'tirosReales', tiros: 494 },
    { desde: '1961-62', campo: 'tirosReales', tiros: 488 },
    { desde: '1960-61', campo: 'tirosReales', tiros: 482 },
    { desde: '1959-60', campo: 'tirosReales', tiros: 457 },
    { desde: '1953-54', campo: 'tirosReales', tiros: 415 },
    { desde: '1952-53', campo: 'tirosReales', tiros: 598 },
    { desde: '1951-52', campo: 'tirosReales', tiros: 564 },
    { desde: '1949-50', campo: 'tirosReales', tiros: 581 },
    { desde: '1948-49', campo: 'tirosReales', tiros: 366 },
    { desde: '1947-48', campo: 'tirosReales', tiros: 293 },
    { desde: '1946-47', campo: 'tirosReales', tiros: 366 },
  ],
};

export const MINIMO_HISTORICO: Record<ShootingPctStat, string> = {
  fieldGoalPct: '2.000 canastas',
  threePointPct: '250 triples',
  freeThrowPct: '1.200 tiros libres',
  trueShootingPct: '5.000 tiros',
};

export function esPorcentaje(stat: LeaderStat): stat is ShootingPctStat {
  return stat in MINIMOS;
}

type Tirador = Pick<LeaderEntry, CampoDeTiro | 'teamGames'>;

function tirosDe(jugador: Tirador, campo: Minimo['campo']): number {
  return campo === 'tirosReales'
    ? (jugador.fgAttempted ?? 0) + PESO_TIRO_LIBRE * (jugador.ftAttempted ?? 0)
    : (jugador[campo] ?? 0);
}

export function llegaAlMinimoDeTiros(
  jugador: Tirador,
  stat: ShootingPctStat,
  season: string,
  maxPartidos: number,
): boolean {
  const minimo = MINIMOS[stat].find((m) => season >= m.desde);
  if (!minimo) return false;

  const partidos = jugador.teamGames ?? maxPartidos;
  const parte = minimo.porPartido ? Math.min(partidos / PARTIDOS_COMPLETOS, 1) : 1;
  return tirosDe(jugador, minimo.campo) >= Math.round(minimo.tiros * parte);
}
