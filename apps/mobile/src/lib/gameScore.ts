import type { GameBoxScoreEntry } from '@/types/domain';

/**
 * Game Score de Hollinger:
 * PTS + 0.4*FGM - 0.7*FGA - 0.4*(FTA-FTM) + 0.7*ORB + 0.3*DRB
 * + STL + 0.7*AST + 0.7*BLK - 0.4*PF - TOV
 *
 * Como no tenemos rebotes desglosados ni faltas, usamos una versión simplificada
 * que pondera todo lo que tenemos.
 */
export function calculateGameScore(entry: LineaValorable): number {
  return Math.round(valorLinea(entry) * 10) / 10;
}

export function haJugado(entry: LineaValorable & { minutes: number }): boolean {
  return entry.minutes > 0 || valorLinea(entry) !== 0;
}

type LineaValorable = Pick<
  GameBoxScoreEntry,
  | 'points'
  | 'rebounds'
  | 'assists'
  | 'steals'
  | 'blocks'
  | 'turnovers'
  | 'fgMade'
  | 'fgAttempted'
  | 'ftMade'
  | 'ftAttempted'
>;

/** La misma cuenta sin redondear, para ordenar sin empates. */
export function valorLinea(entry: LineaValorable): number {
  return (
    entry.points +
    0.4 * entry.fgMade -
    0.7 * entry.fgAttempted -
    0.4 * (entry.ftAttempted - entry.ftMade) +
    0.5 * entry.rebounds +
    entry.steals +
    0.7 * entry.assists +
    0.7 * entry.blocks -
    entry.turnovers
  );
}
