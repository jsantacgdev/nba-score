import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { CANAL, enviarExpo, type MensajeExpo } from '../_shared/expo.ts';
import { type Alerta, avisosPara, type Ficha, type Seguidos } from './textos.ts';

const SECRETO = Deno.env.get('NOTIFY_GAMES_SECRET');
const HORAS_VIGENCIA = 6;

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } },
);

type Dispositivo = Seguidos & { token: string };

function json(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (!SECRETO || req.headers.get('Authorization') !== `Bearer ${SECRETO}`) {
    return json({ error: 'Unauthorized' }, 401);
  }

  try {
    return json(await revisar());
  } catch (error) {
    console.error('notify-players:', error);
    return json({ error: String(error) }, 500);
  }
});

async function revisar() {
  const alertas = await reservar();
  if (alertas.length === 0) return { avisos: 0, alertas: 0 };

  let mensajes: MensajeExpo[];
  try {
    mensajes = await preparar(alertas);
  } catch (error) {
    await soltar(alertas);
    throw error;
  }
  if (mensajes.length === 0) return { avisos: 0, alertas: alertas.length };

  const enviado = await enviarExpo(supabase, mensajes);
  if (!enviado) {
    await soltar(alertas);
    return { avisos: 0, alertas: alertas.length, motivo: 'Expo no ha aceptado el envío' };
  }

  return { avisos: mensajes.length, alertas: alertas.length };
}

async function reservar(): Promise<Alerta[]> {
  const desde = new Date(Date.now() - HORAS_VIGENCIA * 3_600_000).toISOString();
  const { data, error } = await supabase
    .from('player_alerts')
    .update({ sent_at: new Date().toISOString() })
    .is('sent_at', null)
    .gte('created_at', desde)
    .select(
      'id, player_id, kind, from_team_id, to_team_id, deal_id, injury_type, injury_side, injury_status, return_date',
    );
  if (error) throw error;
  return ((data ?? []) as Alerta[]).sort((a, b) => a.id - b.id);
}

async function soltar(alertas: Alerta[]): Promise<void> {
  const { error } = await supabase
    .from('player_alerts')
    .update({ sent_at: null })
    .in('id', alertas.map((a) => a.id));
  if (error) console.error('No se han podido soltar las alertas:', error);
}

async function preparar(alertas: Alerta[]): Promise<MensajeExpo[]> {
  const ids = [...new Set(alertas.map((a) => a.player_id))];
  const [dispositivos, jugadores, temporadas, equipos] = await Promise.all([
    supabase.from('push_devices').select('token, team_ids, player_ids').eq('enabled', true),
    supabase.from('players').select('id, first_name, last_name, team_id').in('id', ids),
    supabase
      .from('player_season_history')
      .select('player_id, minutes')
      .in('player_id', ids)
      .order('season', { ascending: true }),
    supabase.from('teams').select('id, name'),
  ]);
  const fallo = dispositivos.error ?? jugadores.error ?? temporadas.error ?? equipos.error;
  if (fallo) throw fallo;

  const minutos = new Map(
    (temporadas.data ?? []).map((t) => [t.player_id as string, Number(t.minutes ?? 0)]),
  );
  const fichas = new Map<string, Ficha>(
    (jugadores.data ?? []).map((j) => [
      j.id,
      {
        nombre: `${j.first_name} ${j.last_name}`,
        team_id: j.team_id,
        minutos: minutos.get(j.id) ?? 0,
      },
    ]),
  );
  const datos = {
    fichas,
    equipos: new Map((equipos.data ?? []).map((e) => [e.id as string, e.name as string])),
    hoy: new Date().toISOString().slice(0, 10),
  };

  return ((dispositivos.data ?? []) as Dispositivo[]).flatMap((d) =>
    avisosPara(d, alertas, datos).map((aviso) => ({
      to: d.token,
      ...aviso,
      channelId: CANAL,
      priority: 'high' as const,
      sound: 'default' as const,
    })),
  );
}
