import { supabase } from '@/lib/supabase';
import { sinRepetidos } from './duplicados';
import type { FeedEntry, FeedKind } from '@/types/domain';
import type { Database } from '@/types/database';

/**
 * El hilo de novedades: titulares de ESPN Deportes, lesiones vigentes y
 * movimientos, ordenados por fecha.
 *
 * El filtro va al servidor y no aqui porque las tres fuentes llevan ritmos
 * muy distintos: las lesiones se reportan a dias vista y los titulares
 * salen cada hora, asi que filtrar en la app obligaria a traerse el hilo
 * entero para enseñar cuatro filas.
 */
export async function fetchNovedades(limit = 60, kind?: FeedKind): Promise<FeedEntry[]> {
  const { data, error } = await supabase.rpc('novedades', {
    target_limit: limit,
    kind_filter: kind,
  });
  if (error) throw error;

  // Solo los movimientos pueden venir repetidos (ver duplicados.ts)
  const filas = sinRepetidos(data ?? [], (row) =>
    row.kind === 'movement' && row.deal_id
      ? `${row.deal_id}|${row.player_id ?? row.title}|${row.team_id}`
      : null,
  );

  return juntarTraspasos(filas.map(aEntrada));
}

type FilaNovedad = Database['public']['Functions']['novedades']['Returns'][number];

/**
 * Un traspaso llega como una fila por pieza: Porter Jr. a los Pelicans,
 * Mann a los Pelicans, Murphy III a los Nets... En el hilo se quiere una
 * sola entrada con los equipos que intervienen; las piezas están al
 * tocarla, en la pantalla de la operación. La entrada ocupa el sitio de la
 * primera pieza, que es el de la operación: todas llevan la misma fecha.
 */
function juntarTraspasos(entradas: FeedEntry[]): FeedEntry[] {
  const porOperacion = new Map<string, FeedEntry>();
  const resultado: FeedEntry[] = [];

  for (const e of entradas) {
    if (e.kind !== 'movement' || e.subtitle !== 'Trade' || !e.dealId) {
      resultado.push(e);
      continue;
    }

    let traspaso = porOperacion.get(e.dealId);
    if (!traspaso) {
      traspaso = {
        kind: 'movement',
        id: `deal:${e.dealId}`,
        happenedAt: e.happenedAt,
        title: 'Traspaso',
        subtitle: 'Trade',
        dealId: e.dealId,
        teams: [],
      };
      porOperacion.set(e.dealId, traspaso);
      resultado.push(traspaso);
    }

    for (const equipo of [e.otherTeam, e.team]) {
      if (equipo && !traspaso.teams!.some((t) => t.id === equipo.id)) {
        traspaso.teams!.push(equipo);
      }
    }
  }

  return resultado;
}

function aEntrada(row: FilaNovedad): FeedEntry {
  return {
    kind: row.kind as FeedKind,
    id: row.id,
    happenedAt: new Date(row.happened_at),
    title: row.title ?? '',
    subtitle: row.subtitle ?? undefined,
    detail: row.detail ?? undefined,
    link: row.link ?? undefined,
    imageUrl: row.image_url ?? undefined,
    playerId: row.player_id ?? undefined,
    playerName: row.player_name || undefined,
    photoUrl: row.photo_url ?? undefined,
    team: row.team_id
      ? {
          id: row.team_id,
          abbreviation: row.team_abbreviation ?? '?',
          logoUrl: row.team_logo_url ?? undefined,
        }
      : undefined,
    otherTeam: row.other_team_id
      ? {
          id: row.other_team_id,
          abbreviation: row.other_abbreviation ?? '?',
          logoUrl: row.other_logo_url ?? undefined,
        }
      : undefined,
    dealId: row.deal_id ?? undefined,
    injuryType: row.injury_type ?? undefined,
    injurySide: row.injury_side ?? undefined,
  };
}
