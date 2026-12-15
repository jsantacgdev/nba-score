import { supabase } from '@/lib/supabase';
import { fetchSeasonPlayers } from '@/lib/api/leaders';
import { probabilidadesSinMargen } from '@/lib/rookieRace';
import type { LeaderEntry, RookieRaceOdds } from '@/types/domain';

/** PostgREST no devuelve más de 1000 filas por petición. */
const PAGINA = 1000;

/**
 * Quien salió en un draft anterior a este pudo jugar antes de 1984-85,
 * donde empieza el historial, y parecer rookie al volver: Joe Barry Carroll
 * en 1985-86, tras un año en Italia. No se puede confirmar y queda fuera.
 * Con este corte desaparecen los 17 casos de 1985-86 y 1986-87 y no se
 * pierde ningún rookie de verdad de los años siguientes.
 */
const DRAFT_SIN_HISTORIAL = 1983;

/**
 * Los rookies de una temporada, ordenados por puntos.
 *
 * Rookie es quien no tiene ninguna temporada anterior en el historial, que
 * llega hasta 1984-85. Con 2026-27 salen exactamente los mismos 63 que la
 * NBA marca con experiencia 0, y así vale también para temporadas pasadas,
 * donde ese dato ya no sirve.
 */
export async function fetchSeasonRookies(season: string): Promise<LeaderEntry[]> {
  const jugadores = await fetchSeasonPlayers(season, 'points');
  if (jugadores.length === 0) return [];

  const ids = jugadores.map((j) => j.playerId);
  const conPasado = new Set<string>();

  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await supabase
      .from('player_season_history')
      .select('player_id')
      .lt('season', season)
      .in('player_id', ids)
      .order('player_id')
      .order('season')
      .range(desde, desde + PAGINA - 1);

    if (error) throw error;
    const filas = data ?? [];
    for (const fila of filas) conPasado.add(fila.player_id);
    if (filas.length < PAGINA) break;
  }

  // En la primera temporada del historial no hay con qué comparar y todos
  // parecerían rookies
  if (conPasado.size === 0) return [];

  const candidatos = jugadores.filter((j) => !conPasado.has(j.playerId));
  if (candidatos.length === 0) return [];

  const { data: antiguos, error } = await supabase
    .from('draft_picks')
    .select('player_id')
    .in(
      'player_id',
      candidatos.map((j) => j.playerId),
    )
    .lt('draft_year', DRAFT_SIN_HISTORIAL);

  if (error) throw error;
  const sinConfirmar = new Set((antiguos ?? []).map((d) => d.player_id));

  return candidatos
    .filter((j) => !sinConfirmar.has(j.playerId))
    .map((j, i) => ({ ...j, rank: i + 1 }));
}

const BASE_ESPN = 'https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/seasons';

async function pedirEspn<T>(url: string): Promise<T> {
  // ESPN da sus enlaces internos con http, que Android no deja usar a la
  // app publicada
  const respuesta = await fetch(url.replace(/^http:/, 'https:'));
  if (!respuesta.ok) throw new Error(`ESPN respondio ${respuesta.status}`);
  return (await respuesta.json()) as T;
}

/** ESPN nombra cada temporada por el año en que acaba: 2026-27 es 2027. */
function anioEspn(season: string): number {
  return Number(season.slice(0, 4)) + 1;
}

type FuturosEspn = {
  items?: {
    name?: string;
    futures?: {
      provider?: { name?: string };
      books?: { athlete?: { $ref?: string }; value?: string }[];
    }[];
  }[];
};

type AtletaEspn = {
  id?: string;
  displayName?: string;
  headshot?: { href?: string };
};

/**
 * Cuotas del Rookie del Año, de la casa que ESPN pone primero (DraftKings).
 * null si ESPN no tiene ese mercado para la temporada.
 */
export async function fetchRookieOdds(season: string): Promise<RookieRaceOdds | null> {
  const anio = anioEspn(season);
  const futuros = await pedirEspn<FuturosEspn>(`${BASE_ESPN}/${anio}/futures?limit=50`);

  const mercado = futuros.items?.find((m) => /rookie of the year/i.test(m.name ?? ''));
  const casa = mercado?.futures?.[0];
  const apuestas = (casa?.books ?? []).flatMap((b) =>
    b.athlete?.$ref && b.value ? [{ ref: b.athlete.$ref, cuota: b.value }] : [],
  );
  if (apuestas.length === 0) return null;

  // Cada cuota solo trae el enlace al jugador: el nombre hay que pedirlo.
  // Si falla uno se queda fuera, sin tumbar la lista entera
  const atletas = await Promise.all(
    apuestas.map((a) => pedirEspn<AtletaEspn>(a.ref).catch(() => null)),
  );

  // El margen se quita sobre todo el mercado, también si falla algún nombre
  const probabilidades = probabilidadesSinMargen(apuestas.map((a) => a.cuota));

  const entries = apuestas.flatMap((a, i) => {
    const atleta = atletas[i];
    if (!atleta?.displayName) return [];
    return [
      {
        espnId: String(atleta.id ?? ''),
        name: atleta.displayName,
        photoUrl: atleta.headshot?.href,
        odds: a.cuota,
        probability: probabilidades[i] ?? 0,
      },
    ];
  });

  return {
    provider: casa?.provider?.name ?? 'ESPN',
    entries: entries.sort((a, b) => b.probability - a.probability),
  };
}
