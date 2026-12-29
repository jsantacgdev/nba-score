// Avisa a cada móvil cuando empieza y cuando acaba un partido de sus
// equipos favoritos, y cuando acaba uno en el que ha jugado alguno de sus
// jugadores favoritos, con lo que ha hecho.
//
// La llama pg_cron cada minuto (ver la migración push_notifications). El
// estado sale del marcador de ESPN y no de la tabla games, que solo se
// actualiza cada 15 minutos desde GitHub Actions: un aviso de inicio con
// ese retraso ya no sirve.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { type Jugador, lineasDeResumen, textosPorJugador } from './jugadores.ts';

const SECRETO = Deno.env.get('NOTIFY_GAMES_SECRET');

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } },
);

const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const ESPN_SCOREBOARD = `${ESPN}/scoreboard`;
const ESPN_RESUMEN = `${ESPN}/summary`;
// ESPN responde 403 a todo User-Agent que empiece por "Deno", que es el que
// pone fetch aquí por defecto. Con este responde normal.
const CABECERAS_ESPN = { 'User-Agent': 'nba-scores/1.0', Accept: 'application/json' };
const EXPO_PUSH = 'https://exp.host/--/api/v2/push/send';

// Debe coincidir con el canal que crea la app (src/lib/notifications.ts)
const CANAL = 'avisos';

// Partidos que miramos: los que empiezan en los próximos minutos (la hora
// de la tabla puede ir algo por detrás de la real) y los que empezaron
// hace menos de 8 horas, de sobra para que acaben con prórrogas.
const MINUTOS_ADELANTE = 15;
const HORAS_ATRAS = 8;

// ESPN abrevia seis equipos de otra forma que la NBA (igual que la app)
const ABREVIATURAS_ESPN: Record<string, string> = {
  GS: 'GSW',
  NO: 'NOP',
  NY: 'NYK',
  SA: 'SAS',
  UTAH: 'UTA',
  WSH: 'WAS',
};

type Partido = {
  id: string;
  espn_event_id: string | null;
  home_team_id: string;
  away_team_id: string;
  starts_at: string;
};

type Equipo = { id: string; name: string; abbreviation: string };

type Dispositivo = { token: string; team_ids: string[]; player_ids: string[] };

type EventoEspn = {
  id: string;
  estado: string; // pre | in | post
  terminado: boolean;
  periodo: number;
  local: { abreviatura: string; puntos: number };
  visitante: { abreviatura: string; puntos: number };
};

type Momento = 'start' | 'final';

type MensajeExpo = {
  to: string;
  title: string;
  body: string;
  data: Record<string, string>;
  channelId: string;
  priority: 'high';
  sound: 'default';
};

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
    console.error('notify-games:', error);
    return json({ error: String(error) }, 500);
  }
});

async function revisar() {
  const { data: filasDispositivos, error: errorDispositivos } = await supabase
    .from('push_devices')
    .select('token, team_ids, player_ids')
    .eq('enabled', true);
  if (errorDispositivos) throw errorDispositivos;
  const dispositivos = (filasDispositivos ?? []) as Dispositivo[];

  // De un jugador interesan los partidos del equipo en el que está
  const jugadores = await jugadoresSeguidos(dispositivos);
  const seguidos = [
    ...new Set([
      ...dispositivos.flatMap((d) => d.team_ids),
      ...jugadores.flatMap((j) => (j.team_id ? [j.team_id] : [])),
    ]),
  ];
  if (seguidos.length === 0) return { avisos: 0, motivo: 'nadie sigue nada' };

  const ahora = Date.now();
  // Los ids de equipo son numéricos (los de la NBA), así que van tal cual
  const lista = seguidos.join(',');
  const { data: filasPartidos, error: errorPartidos } = await supabase
    .from('games')
    .select('id, espn_event_id, home_team_id, away_team_id, starts_at')
    .gte('starts_at', new Date(ahora - HORAS_ATRAS * 3_600_000).toISOString())
    .lte('starts_at', new Date(ahora + MINUTOS_ADELANTE * 60_000).toISOString())
    .or(`home_team_id.in.(${lista}),away_team_id.in.(${lista})`);
  if (errorPartidos) throw errorPartidos;
  const partidos = (filasPartidos ?? []) as Partido[];
  if (partidos.length === 0) return { avisos: 0, motivo: 'ningún partido en la ventana' };

  const { data: enviados, error: errorEnviados } = await supabase
    .from('push_sent')
    .select('game_id, kind')
    .in('game_id', partidos.map((p) => p.id));
  if (errorEnviados) throw errorEnviados;

  const hecho = new Set((enviados ?? []).map((e) => `${e.game_id}:${e.kind}`));
  // Con el final avisado ya no queda nada que mirar de ese partido
  const pendientes = partidos.filter((p) => !hecho.has(`${p.id}:final`));
  if (pendientes.length === 0) return { avisos: 0, motivo: 'todo avisado' };

  const { data: filasEquipos, error: errorEquipos } = await supabase
    .from('teams')
    .select('id, name, abbreviation');
  if (errorEquipos) throw errorEquipos;
  const equipos = (filasEquipos ?? []) as Equipo[];

  const equipoPorId = new Map(equipos.map((e) => [e.id, e]));
  const idPorAbreviatura = new Map(equipos.map((e) => [e.abbreviation, e.id]));

  // ESPN agrupa los partidos por fecha de la costa este
  const fechas = [...new Set(pendientes.map((p) => fechaCostaEste(new Date(p.starts_at))))];
  const eventos = (await Promise.all(fechas.map(pedirEspn))).flat();

  let avisos = 0;
  const detalle: string[] = [];

  for (const partido of pendientes) {
    const evento =
      eventos.find((e) => e.id === partido.espn_event_id) ??
      eventos.find(
        (e) =>
          idPorAbreviatura.get(e.visitante.abreviatura) === partido.away_team_id &&
          idPorAbreviatura.get(e.local.abreviatura) === partido.home_team_id,
      );
    if (!evento) continue;

    let momento: Momento | null = null;
    if (evento.terminado) {
      momento = 'final';
    } else if (
      evento.estado === 'in' &&
      evento.periodo === 1 &&
      !hecho.has(`${partido.id}:start`)
    ) {
      // Solo en el primer cuarto: si la función estuvo parada y el
      // partido ya va por el segundo, un "empieza" llega tarde
      momento = 'start';
    }
    if (!momento) continue;

    const visitante = equipoPorId.get(partido.away_team_id);
    const local = equipoPorId.get(partido.home_team_id);
    if (!visitante || !local) continue;

    const equiposPartido = [partido.home_team_id, partido.away_team_id];
    const candidatos =
      momento === 'final'
        ? jugadores.filter((j) => j.team_id && equiposPartido.includes(j.team_id))
        : [];
    const lineas = candidatos.length ? await lineasDe(evento.id, candidatos) : new Map();

    // Quien solo sigue a un jugador no recibe nada si ese día no jugó
    const destinatarios = dispositivos
      .map((d) => ({
        token: d.token,
        sigueEquipo: d.team_ids.some((id) => equiposPartido.includes(id)),
        lineas: d.player_ids.flatMap((id) => lineas.get(id) ?? []),
      }))
      .filter((d) => d.sigueEquipo || d.lineas.length > 0);
    // Un final sin nadie a quien avisar también se apunta: si no, se
    // volvería a pedir su box score cada minuto
    if (destinatarios.length === 0 && momento === 'start') continue;

    // Se reserva antes de enviar: si otra ejecución ya lo cogió, no sale doble
    const { data: reservado, error: errorReserva } = await supabase
      .from('push_sent')
      .upsert(
        { game_id: partido.id, kind: momento, devices: destinatarios.length },
        { onConflict: 'game_id,kind', ignoreDuplicates: true },
      )
      .select('game_id');
    if (errorReserva) throw errorReserva;
    if (!reservado?.length || destinatarios.length === 0) continue;

    const { title, body } = texto(momento, visitante, local, evento);
    const mensajes: MensajeExpo[] = destinatarios.map((d) => ({
      to: d.token,
      title,
      // Las líneas van primero: Android recorta el aviso plegado
      body: [...d.lineas, body].join('\n'),
      data: { gameId: partido.id },
      channelId: CANAL,
      priority: 'high',
      sound: 'default',
    }));

    const enviado = await enviarExpo(mensajes);
    if (!enviado) {
      // Expo no respondió: se suelta la reserva para reintentar en un minuto
      await supabase.from('push_sent').delete().eq('game_id', partido.id).eq('kind', momento);
      continue;
    }

    avisos += mensajes.length;
    detalle.push(`${momento} ${visitante.abbreviation}@${local.abbreviation}`);
  }

  return { avisos, detalle };
}

async function jugadoresSeguidos(dispositivos: Dispositivo[]): Promise<Jugador[]> {
  const ids = [...new Set(dispositivos.flatMap((d) => d.player_ids))];
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from('players')
    .select('id, first_name, last_name, team_id')
    .in('id', ids);
  if (error) throw error;
  return (data ?? []) as Jugador[];
}

/**
 * Lo que hicieron estos jugadores, por id. Si ESPN falla dos veces se queda
 * vacío: el aviso del resultado a quien sigue al equipo no espera por esto.
 */
async function lineasDe(eventoId: string, jugadores: Jugador[]): Promise<Map<string, string>> {
  for (let intento = 1; intento <= 2; intento++) {
    try {
      const respuesta = await fetch(`${ESPN_RESUMEN}?event=${eventoId}`, {
        headers: CABECERAS_ESPN,
      });
      if (!respuesta.ok) throw new Error(`ESPN respondió ${respuesta.status}`);
      return textosPorJugador(jugadores, lineasDeResumen(await respuesta.json()));
    } catch (error) {
      console.warn(`Sin box score de ${eventoId} (intento ${intento}):`, String(error));
      if (intento === 1) await new Promise((r) => setTimeout(r, 1000));
    }
  }
  return new Map();
}

function texto(momento: Momento, visitante: Equipo, local: Equipo, evento: EventoEspn) {
  if (momento === 'start') {
    return { title: `${visitante.name} @ ${local.name}`, body: 'Empieza el partido' };
  }

  const prorrogas = Math.max(0, evento.periodo - 4);
  const body =
    prorrogas === 0
      ? 'Resultado final'
      : prorrogas === 1
        ? 'Resultado final tras la prórroga'
        : `Resultado final tras ${prorrogas} prórrogas`;

  return {
    title: `${visitante.name} ${evento.visitante.puntos} - ${evento.local.puntos} ${local.name}`,
    body,
  };
}

function fechaCostaEste(fecha: Date): string {
  // en-CA da AAAA-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(fecha)
    .replaceAll('-', '');
}

async function pedirEspn(fecha: string): Promise<EventoEspn[]> {
  const respuesta = await fetch(`${ESPN_SCOREBOARD}?dates=${fecha}`, { headers: CABECERAS_ESPN });
  if (!respuesta.ok) throw new Error(`ESPN respondió ${respuesta.status} para ${fecha}`);
  const datos = await respuesta.json();

  // deno-lint-ignore no-explicit-any
  return (datos?.events ?? []).map((evento: any) => {
    const competicion = evento?.competitions?.[0] ?? {};
    const tipo = competicion?.status?.type ?? {};
    // deno-lint-ignore no-explicit-any
    const lado = (homeAway: string): any =>
      // deno-lint-ignore no-explicit-any
      (competicion?.competitors ?? []).find((c: any) => c.homeAway === homeAway) ?? {};
    // deno-lint-ignore no-explicit-any
    const equipo = (c: any) => {
      const abreviatura = String(c?.team?.abbreviation ?? '').toUpperCase();
      return {
        abreviatura: ABREVIATURAS_ESPN[abreviatura] ?? abreviatura,
        puntos: Number(c?.score ?? 0),
      };
    };

    return {
      id: String(evento.id),
      estado: String(tipo.state ?? ''),
      terminado: tipo.completed === true && tipo.name === 'STATUS_FINAL',
      periodo: Number(competicion?.status?.period ?? 0),
      local: equipo(lado('home')),
      visitante: equipo(lado('away')),
    };
  });
}

/** Manda los avisos. Devuelve false si Expo no los ha aceptado. */
async function enviarExpo(mensajes: MensajeExpo[]): Promise<boolean> {
  for (let i = 0; i < mensajes.length; i += 100) {
    const lote = mensajes.slice(i, i + 100);
    const respuesta = await fetch(EXPO_PUSH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(lote),
    });
    if (!respuesta.ok) {
      console.warn(`Expo respondió ${respuesta.status}: ${await respuesta.text()}`);
      return false;
    }

    const { data: tickets = [] } = await respuesta.json();
    let fallaNuestro = false;
    // deno-lint-ignore no-explicit-any
    for (const [j, ticket] of (tickets as any[]).entries()) {
      if (ticket?.status !== 'error') continue;
      console.warn(`Aviso rechazado para ${lote[j].to}:`, JSON.stringify(ticket));
      // La app se desinstaló o el token caducó: no se le vuelve a mandar
      if (ticket?.details?.error === 'DeviceNotRegistered') {
        await supabase.from('push_devices').update({ enabled: false }).eq('token', lote[j].to);
      }
      // Falta o falla la clave FCM en EAS: no ha salido nada, y en cuanto
      // se arregle el siguiente minuto lo vuelve a intentar
      if (ticket?.details?.fault === 'developer') fallaNuestro = true;
    }
    if (fallaNuestro) return false;
  }
  return true;
}
