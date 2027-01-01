import { claveEnfrentamiento } from '@/lib/api/live';
import type { Game, LiveScoreboardGame } from '@/types/domain';

/**
 * Margen para dar por bueno el cruce entre un partido en directo y el
 * nuestro. ESPN usa sus propios identificadores, asi que se cruzan por
 * equipos; la hora evita confundir dos enfrentamientos iguales de dias
 * distintos.
 */
const MARGEN_CRUCE_MS = 12 * 60 * 60 * 1000;

export function fusionarDirecto(game: Game, vivo?: LiveScoreboardGame): Game {
  if (!vivo) return game;

  // Si el cruce fuera al reves, local y visitante irian cambiados
  const invertido =
    vivo.homeAbbr !== game.homeTeam.abbreviation && vivo.awayAbbr === game.homeTeam.abbreviation;

  return {
    ...game,
    status: vivo.status,
    scoreHome: invertido ? vivo.awayScore : vivo.homeScore,
    scoreAway: invertido ? vivo.homeScore : vivo.awayScore,
    period: vivo.period || game.period,
    timeRemaining: vivo.clock ?? game.timeRemaining,
  };
}

export function cruzarDirecto(games: Game[], directo: LiveScoreboardGame[]): Game[] {
  // El cruce va por enfrentamiento y no por identificador: los de ESPN
  // son suyos y no coinciden con los de la NBA.
  const porEnfrentamiento = new Map<string, LiveScoreboardGame[]>();
  for (const vivo of directo) {
    const clave = claveEnfrentamiento(vivo.awayAbbr, vivo.homeAbbr);
    const lista = porEnfrentamiento.get(clave);
    if (lista) lista.push(vivo);
    else porEnfrentamiento.set(clave, [vivo]);
  }

  return games.map((g) => {
    const vivo = porEnfrentamiento
      .get(claveEnfrentamiento(g.awayTeam.abbreviation, g.homeTeam.abbreviation))
      ?.find((v) => Math.abs(v.startsAt.getTime() - g.startsAt.getTime()) < MARGEN_CRUCE_MS);
    return vivo ? fusionarDirecto(g, vivo) : g;
  });
}

/** 1-4 → "Q1".."Q4"; 5 → "PR"; 6 → "PR2"... */
export function textoPeriodo(period?: number): string {
  if (!period) return '';
  if (period <= 4) return `Q${period}`;
  const prorroga = period - 4;
  return prorroga === 1 ? 'PR' : `PR${prorroga}`;
}
