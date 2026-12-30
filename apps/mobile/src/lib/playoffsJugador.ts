import type { PlayerCareerEntry, PlayoffsJugador } from '@/types/domain';

export type MediasPlayoffs = {
  seasons: number;
  gamesPlayed: number;
  /** null lo que la NBA no apuntaba en ninguno de esos playoffs. */
  minutes: number | null;
  points: number | null;
  rebounds: number | null;
  assists: number | null;
  steals: number | null;
  blocks: number | null;
  turnovers: number | null;
  /** null si no intentó ningún tiro de esos. */
  fieldGoalPct: number | null;
  threePointPct: number | null;
  freeThrowPct: number | null;
};

type Dato = (p: PlayoffsJugador) => number | null;

/**
 * Medias por partido de unos cuantos playoffs juntos, o de uno solo. Cada una
 * divide entre los partidos en los que ese dato se apuntaba: los tapones de
 * Kareem empiezan en 1973-74, su cuarta temporada con playoffs.
 */
export function mediasPlayoffs(lista: PlayoffsJugador[]): MediasPlayoffs {
  const suma = (de: Dato) => lista.reduce((n, p) => n + (de(p) ?? 0), 0);
  const media = (de: Dato) => {
    const partidos = suma((p) => (de(p) === null ? 0 : p.gamesPlayed));
    return partidos > 0 ? suma(de) / partidos : null;
  };
  const acierto = (dentro: Dato, intentados: Dato) =>
    suma(intentados) > 0 ? suma(dentro) / suma(intentados) : null;

  return {
    seasons: lista.length,
    gamesPlayed: suma((p) => p.gamesPlayed),
    minutes: media((p) => p.minutes),
    points: media((p) => p.points),
    rebounds: media((p) => p.rebounds),
    assists: media((p) => p.assists),
    steals: media((p) => p.steals),
    blocks: media((p) => p.blocks),
    turnovers: media((p) => p.turnovers),
    fieldGoalPct: acierto(
      (p) => p.fgMade,
      (p) => p.fgAttempted,
    ),
    threePointPct: acierto(
      (p) => p.fg3Made,
      (p) => p.fg3Attempted,
    ),
    freeThrowPct: acierto(
      (p) => p.ftMade,
      (p) => p.ftAttempted,
    ),
  };
}

/** Sus playoffs con la forma de la tabla de carrera, y el anillo si lo ganó. */
export function filasPlayoffs(
  lista: PlayoffsJugador[],
  carrera: PlayerCareerEntry[],
): PlayerCareerEntry[] {
  const conAnillo = new Set(carrera.filter((c) => c.wonChampionship).map((c) => c.season));

  return lista.map((p) => ({
    ...mediasPlayoffs([p]),
    season: p.season,
    teamId: p.team?.id ?? '',
    teamName: p.team?.name ?? '',
    teamAbbreviation: p.team?.abbreviation ?? '',
    teamLogoUrl: p.team?.logoUrl,
    teamCount: 1,
    wonChampionship: conAnillo.has(p.season),
  }));
}
