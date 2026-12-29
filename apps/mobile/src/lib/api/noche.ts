import { fetchBoxScores } from '@/lib/api/gameDetail';
import { fetchGamesBetween } from '@/lib/api/games';
import { limitesDeNoche, nocheDe, ordenarActuaciones, partidoMasIgualado } from '@/lib/noche';
import { supabase } from '@/lib/supabase';
import type { ResumenNoche } from '@/types/domain';

/** De sobra para un partido con prórrogas. */
const MARGEN_FINAL = 5 * 3_600_000;

export async function fetchResumenNoche(noche: string): Promise<ResumenNoche> {
  const { inicio, fin } = limitesDeNoche(noche);
  const todos = await fetchGamesBetween(inicio, fin);
  const partidos = todos.filter((g) => g.status === 'final');
  const lineas = await fetchBoxScores(partidos);

  return {
    noche,
    partidos,
    // Un aplazado se queda sin jugar para siempre: pasadas unas horas no cuenta
    pendientes: todos.filter(
      (g) => g.status !== 'final' && Date.now() < g.startsAt.getTime() + MARGEN_FINAL,
    ).length,
    actuaciones: ordenarActuaciones(partidos, lineas),
    masIgualado: partidoMasIgualado(partidos),
  };
}

/** La noche con partidos acabados más cercana, hacia atrás o hacia delante. */
async function nocheVecina(limite: Date, hacia: 'atras' | 'adelante'): Promise<string | null> {
  const base = supabase.from('games').select('starts_at').eq('status', 'final');
  const { data, error } = await (
    hacia === 'atras'
      ? base.lt('starts_at', limite.toISOString()).order('starts_at', { ascending: false })
      : base.gte('starts_at', limite.toISOString()).order('starts_at')
  )
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ? nocheDe(new Date(data.starts_at)) : null;
}

export async function fetchUltimaNoche(): Promise<string | null> {
  return nocheVecina(new Date(), 'atras');
}

export async function fetchNochesVecinas(
  noche: string,
): Promise<{ anterior: string | null; siguiente: string | null }> {
  const { inicio, fin } = limitesDeNoche(noche);
  const [anterior, siguiente] = await Promise.all([
    nocheVecina(inicio, 'atras'),
    nocheVecina(fin, 'adelante'),
  ]);
  return { anterior, siguiente };
}
