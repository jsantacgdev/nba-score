import type {
  DesglosePartido,
  EquiposPartido,
  GameBoxScoreEntry,
  JugadorEnVivoEspn,
  LineaEquipo,
  LiveGame,
  LivePlayer,
  LiveScoreboardGame,
  LiveTeam,
} from '@/types/domain';

const BASE = 'https://cdn.nba.com/static/json/liveData';

// El CDN de la NBA solo acepta peticiones con pinta de navegador. Sigue
// usandose para el box score en vivo, que ESPN no da en este formato.
const CABECERAS = {
  Referer: 'https://www.nba.com/',
  Origin: 'https://www.nba.com',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
    '(KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  'Sec-Fetch-Dest': 'empty',
  'Sec-Fetch-Mode': 'cors',
  'Sec-Fetch-Site': 'same-site',
};

/**
 * El marcador en directo viene de ESPN, no del CDN de la NBA.
 *
 * El CDN de la NBA responde 403 a la app pase lo que pase: se probaron seis
 * juegos de cabeceras distintos desde el movil, incluido el que funciona
 * desde un PC, y los seis fueron rechazados. El bloqueo no mira las
 * cabeceras sino la pila HTTP de Android. ESPN responde sin pedir nada.
 */
const BASE_ESPN = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';

/**
 * ESPN abrevia seis equipos de otra forma que la NBA.
 *
 * Importa porque sus identificadores de partido son suyos y no se parecen
 * a los de la NBA, asi que los partidos se cruzan por equipos y fecha.
 */
const ABREVIATURAS_ESPN: Record<string, string> = {
  GS: 'GSW',
  NO: 'NOP',
  NY: 'NYK',
  SA: 'SAS',
  UTAH: 'UTA',
  WSH: 'WAS',
};

function abreviatura(valor?: string): string {
  const limpia = String(valor ?? '').toUpperCase();
  return ABREVIATURAS_ESPN[limpia] ?? limpia;
}

/** Clave para cruzar un partido en directo con el de nuestra base. */
export function claveEnfrentamiento(awayAbbr: string, homeAbbr: string): string {
  return `${awayAbbr}@${homeAbbr}`;
}

async function pedirJson<T>(url: string): Promise<T> {
  const respuesta = await fetch(url, { headers: CABECERAS });
  if (!respuesta.ok) throw new Error(`La NBA respondio ${respuesta.status}`);
  return JSON.parse(await respuesta.text()) as T;
}

async function pedirEspn<T>(url: string): Promise<T> {
  const respuesta = await fetch(url);
  if (!respuesta.ok) throw new Error(`ESPN respondio ${respuesta.status}`);
  return (await respuesta.json()) as T;
}

export function relojLegible(iso?: string): string | undefined {
  if (!iso) return undefined;
  const encontrado = /PT(\d+)M([\d.]+)S/.exec(iso);
  if (!encontrado) return undefined;
  const minutos = Number(encontrado[1]);
  const segundos = Math.floor(Number(encontrado[2]));
  if (minutos === 0 && segundos === 0) return undefined;
  return `${minutos}:${String(segundos).padStart(2, '0')}`;
}

/**
 * Estado de ESPN al nuestro.
 *
 * Solo 'STATUS_SCHEDULED' y 'STATUS_FINAL' son definitivos; el descanso y
 * el fin de cuarto son nombres propios que siguen siendo partido en juego,
 * asi que cualquier otro estado cuenta como en vivo.
 */
function estadoEspn(nombre: string): 'scheduled' | 'live' | 'final' {
  if (nombre === 'STATUS_SCHEDULED') return 'scheduled';
  if (nombre === 'STATUS_FINAL') return 'final';
  if (nombre === 'STATUS_POSTPONED' || nombre === 'STATUS_CANCELED') return 'scheduled';
  return 'live';
}

export async function fetchLiveScoreboard(): Promise<LiveScoreboardGame[]> {
  const datos = await pedirEspn<any>(`${BASE_ESPN}/scoreboard`);

  return (datos?.events ?? []).map((evento: any) => {
    const competicion = evento?.competitions?.[0] ?? {};
    const estado = competicion?.status ?? {};
    const tipo = estado?.type ?? {};

    const equipos: Record<string, any> = {};
    for (const competidor of competicion?.competitors ?? []) {
      equipos[competidor.homeAway] = competidor;
    }
    const local = equipos.home ?? {};
    const visitante = equipos.away ?? {};

    const estadoPartido = estadoEspn(String(tipo.name ?? ''));
    // En un partido terminado ESPN sigue mandando "12:00": solo vale el
    // reloj mientras se juega
    const reloj =
      estadoPartido === 'live' ? String(estado.displayClock ?? '').trim() : '';

    return {
      gameId: String(evento.id),
      startsAt: new Date(evento.date ?? competicion.date ?? Date.now()),
      status: estadoPartido,
      statusText: String(tipo.shortDetail ?? tipo.description ?? '').trim(),
      period: Number(estado.period ?? 0),
      // ESPN manda "0.0" cuando no hay reloj que enseñar
      clock: reloj && reloj !== '0.0' ? reloj : undefined,
      homeAbbr: abreviatura(local?.team?.abbreviation),
      awayAbbr: abreviatura(visitante?.team?.abbreviation),
      homeScore: Number(local?.score ?? 0),
      awayScore: Number(visitante?.score ?? 0),
    } satisfies LiveScoreboardGame;
  });
}


/**
 * Box score por jugador desde ESPN, para los partidos en juego.
 *
 * El del CDN de la NBA no sirve desde el movil (403), y la base no tiene
 * nada hasta que el partido termina y pasa el job, asi que sin esto las
 * estadisticas salen vacias justo cuando mas interesan.
 */

function entero(valor?: string): number {
  const n = Number(String(valor ?? '').replace('+', '').trim());
  return Number.isFinite(n) ? n : 0;
}

/** ESPN manda los tiros como "6-17": anotados y lanzados juntos. */
function tiros(valor?: string): [number, number] {
  const partes = String(valor ?? '').split('-');
  return [entero(partes[0]), entero(partes[1])];
}

export async function fetchLiveBoxScore(eventId: string): Promise<JugadorEnVivoEspn[]> {
  const datos = await pedirEspn<any>(`${BASE_ESPN}/summary?event=${eventId}`);

  const jugadores: JugadorEnVivoEspn[] = [];
  for (const equipo of datos?.boxscore?.players ?? []) {
    const abreviatura_ = abreviatura(equipo?.team?.abbreviation);
    const bloqueEstadisticas = equipo?.statistics?.[0] ?? {};
    const etiquetas: string[] = bloqueEstadisticas.labels ?? [];

    // Se busca cada dato por su etiqueta y no por su posicion, que ESPN
    // podria reordenar sin avisar
    const indice = (etiqueta: string) => etiquetas.indexOf(etiqueta);

    for (const atleta of bloqueEstadisticas.athletes ?? []) {
      const valores: string[] = atleta?.stats ?? [];
      if (!valores.length) continue;

      const dato = (etiqueta: string) => {
        const i = indice(etiqueta);
        return i >= 0 ? valores[i] : undefined;
      };

      const [fgM, fgA] = tiros(dato('FG'));
      const [fg3M, fg3A] = tiros(dato('3PT'));
      const [ftM, ftA] = tiros(dato('FT'));

      jugadores.push({
        nombre: String(atleta?.athlete?.displayName ?? '').trim(),
        espnId: String(atleta?.athlete?.id ?? ''),
        teamAbbr: abreviatura_,
        starter: atleta?.starter === true,
        minutes: entero(dato('MIN')),
        points: entero(dato('PTS')),
        rebounds: entero(dato('REB')),
        assists: entero(dato('AST')),
        steals: entero(dato('STL')),
        blocks: entero(dato('BLK')),
        turnovers: entero(dato('TO')),
        fgMade: fgM,
        fgAttempted: fgA,
        fg3Made: fg3M,
        fg3Attempted: fg3A,
        ftMade: ftM,
        ftAttempted: ftA,
        plusMinus: entero(dato('+/-')),
      });
    }
  }

  return jugadores;
}

export function minutosJugados(iso?: string): number {
  if (!iso) return 0;
  const encontrado = /PT(\d+)M([\d.]+)S/.exec(iso);
  if (!encontrado) return 0;
  return Number(encontrado[1]) + Number(encontrado[2]) / 60;
}

function mapearJugadores(equipo: any): LivePlayer[] {
  return (equipo?.players ?? []).map((p: any) => {
    const s = p.statistics ?? {};
    return {
      playerId: String(p.personId),
      name: String(p.name ?? ''),
      firstName: String(p.firstName ?? ''),
      lastName: String(p.familyName ?? ''),
      jerseyNumber: p.jerseyNum ? String(p.jerseyNum) : undefined,
      starter: p.starter === '1',
      onCourt: p.oncourt === '1',
      played: p.played === '1',
      minutes: String(s.minutes ?? ''),
      minutosJugados: minutosJugados(s.minutes),
      points: s.points ?? 0,
      rebounds: s.reboundsTotal ?? 0,
      reboundsOffensive: s.reboundsOffensive ?? 0,
      reboundsDefensive: s.reboundsDefensive ?? 0,
      assists: s.assists ?? 0,
      steals: s.steals ?? 0,
      blocks: s.blocks ?? 0,
      turnovers: s.turnovers ?? 0,
      fouls: s.foulsPersonal ?? 0,
      fgMade: s.fieldGoalsMade ?? 0,
      fgAttempted: s.fieldGoalsAttempted ?? 0,
      fg3Made: s.threePointersMade ?? 0,
      fg3Attempted: s.threePointersAttempted ?? 0,
      ftMade: s.freeThrowsMade ?? 0,
      ftAttempted: s.freeThrowsAttempted ?? 0,
      plusMinus: s.plusMinusPoints ?? 0,
    };
  });
}

function gameScore(p: LivePlayer): number {
  return (
    p.points +
    0.4 * p.fgMade -
    0.7 * p.fgAttempted -
    0.4 * (p.ftAttempted - p.ftMade) +
    0.7 * p.reboundsOffensive +
    0.3 * p.reboundsDefensive +
    p.steals +
    0.7 * p.assists +
    0.7 * p.blocks -
    0.4 * p.fouls -
    p.turnovers
  );
}

export function boxScoreDesdeDirecto(equipo: LiveTeam, teamId: string): GameBoxScoreEntry[] {
  return equipo.players.map((p) => ({
    playerId: p.playerId,
    firstName: p.firstName || p.name.split(' ')[0] || '',
    lastName: p.lastName || p.name.split(' ').slice(1).join(' ') || p.name,
    teamId,
    minutes: p.minutosJugados,
    points: p.points,
    rebounds: p.rebounds,
    assists: p.assists,
    steals: p.steals,
    blocks: p.blocks,
    turnovers: p.turnovers,
    fgMade: p.fgMade,
    fgAttempted: p.fgAttempted,
    fg3Made: p.fg3Made,
    fg3Attempted: p.fg3Attempted,
    ftMade: p.ftMade,
    ftAttempted: p.ftAttempted,
    plusMinus: p.plusMinus,
    gameScore: gameScore(p),
  }));
}

export async function fetchLiveGame(gameId: string): Promise<LiveGame | null> {
  const datos = await pedirJson<any>(`${BASE}/boxscore/boxscore_${gameId}.json`);
  const g = datos?.game;
  if (!g) return null;

  return {
    gameId: String(g.gameId),
    status: g.gameStatus === 2 ? 'live' : g.gameStatus === 3 ? 'final' : 'scheduled',
    statusText: String(g.gameStatusText ?? '').trim(),
    period: g.period ?? 0,
    clock: relojLegible(g.gameClock),
    arena: g.arena?.arenaName ? String(g.arena.arenaName) : undefined,
    attendance: g.attendance ?? undefined,
    home: {
      abbreviation: String(g.homeTeam?.teamTricode ?? ''),
      score: g.homeTeam?.score ?? 0,
      periods: (g.homeTeam?.periods ?? []).map((p: any) => p.score ?? 0),
      players: mapearJugadores(g.homeTeam),
    },
    away: {
      abbreviation: String(g.awayTeam?.teamTricode ?? ''),
      score: g.awayTeam?.score ?? 0,
      periods: (g.awayTeam?.periods ?? []).map((p: any) => p.score ?? 0),
      players: mapearJugadores(g.awayTeam),
    },
  };
}

export async function fetchPlayerPeriods(
  gameId: string,
): Promise<Record<string, Record<number, number>>> {
  const datos = await pedirJson<any>(`${BASE}/playbyplay/playbyplay_${gameId}.json`);
  const acciones = datos?.game?.actions ?? [];

  const porJugador: Record<string, Record<number, number>> = {};

  for (const a of acciones) {
    if (a?.shotResult !== 'Made') continue;
    const personId = a?.personId ? String(a.personId) : null;
    if (!personId) continue;

    const valor = a.actionType === '3pt' ? 3 : a.actionType === 'freethrow' ? 1 : 2;
    const periodo = Number(a.period ?? 0);
    if (!periodo) continue;

    porJugador[personId] ??= {};
    porJugador[personId][periodo] = (porJugador[personId][periodo] ?? 0) + valor;
  }

  return porJugador;
}

function vacio(espnId: string, nombre: string, teamAbbr: string): JugadorEnVivoEspn {
  return {
    nombre,
    espnId,
    teamAbbr,
    starter: false,
    minutes: 0,
    points: 0,
    rebounds: 0,
    assists: 0,
    steals: 0,
    blocks: 0,
    turnovers: 0,
    fgMade: 0,
    fgAttempted: 0,
    fg3Made: 0,
    fg3Attempted: 0,
    ftMade: 0,
    ftAttempted: 0,
    plusMinus: 0,
  };
}

function lineaVacia(): LineaEquipo {
  return {
    points: 0,
    fgMade: 0,
    fgAttempted: 0,
    fg3Made: 0,
    fg3Attempted: 0,
    ftMade: 0,
    ftAttempted: 0,
    reboundsOffensive: 0,
    reboundsDefensive: 0,
    assists: 0,
    steals: 0,
    blocks: 0,
    turnovers: 0,
    fouls: 0,
  };
}

/**
 * Total de un equipo sumando a sus jugadores.
 *
 * ESPN tambien manda un bloque ya sumado, pero en los partidos anteriores a
 * 2020 suele venir con los datos cambiados de sitio (4 asistencias, 0
 * faltas). Solo se le hace caso si coincide con la suma, y entonces aporta
 * lo que los jugadores no tienen: las perdidas de equipo, como agotar la
 * posesion, y los puntos en la pintura o al contraataque.
 */
function totalDeEquipo(jugadores: any, bloque: any): LineaEquipo | null {
  const estadisticas = jugadores?.statistics?.[0] ?? {};
  const etiquetas: string[] = estadisticas.labels ?? [];
  const total = lineaVacia();

  for (const atleta of estadisticas.athletes ?? []) {
    const valores: string[] = atleta?.stats ?? [];
    if (!valores.length) continue;

    const dato = (etiqueta: string) => valores[etiquetas.indexOf(etiqueta)];
    const [fgM, fgA] = tiros(dato('FG'));
    const [fg3M, fg3A] = tiros(dato('3PT'));
    const [ftM, ftA] = tiros(dato('FT'));

    total.points += entero(dato('PTS'));
    total.fgMade += fgM;
    total.fgAttempted += fgA;
    total.fg3Made += fg3M;
    total.fg3Attempted += fg3A;
    total.ftMade += ftM;
    total.ftAttempted += ftA;
    total.reboundsOffensive += entero(dato('OREB'));
    total.reboundsDefensive += entero(dato('DREB'));
    total.assists += entero(dato('AST'));
    total.steals += entero(dato('STL'));
    total.blocks += entero(dato('BLK'));
    total.turnovers += entero(dato('TO'));
    total.fouls += entero(dato('PF'));
  }

  // Algunos partidos de 2016 y 2017 traen la tabla entera a cero
  if (!total.fgAttempted) return null;

  const deBloque = (nombre: string): number | undefined => {
    const valor = (bloque?.statistics ?? []).find((s: any) => s?.name === nombre)?.displayValue;
    return valor === undefined ? undefined : entero(valor);
  };
  const fiable =
    deBloque('assists') === total.assists &&
    deBloque('fouls') === total.fouls &&
    deBloque('totalRebounds') === total.reboundsOffensive + total.reboundsDefensive;
  if (!fiable) return total;

  return {
    ...total,
    turnovers: deBloque('totalTurnovers') ?? total.turnovers,
    pointsInPaint: deBloque('pointsInPaint'),
    fastBreakPoints: deBloque('fastBreakPoints'),
    largestLead: deBloque('largestLead'),
  };
}

/** El aro en la pista de ESPN, que mide 50 pies de ancho. */
const ARO_X = 25;

/** Distancias de la linea de tres, en pies: el arco y las esquinas. */
const ARCO = 23.75;
const ESQUINA = 22;
const FONDO_ESQUINA = 9;

/**
 * Puntos que valia un tiro, entrara o no.
 *
 * Ningun dato de ESPN es fiable siempre: de 2012 a 2019 scoreValue da los
 * triples como canastas de dos, y en 2021-22 pointsAttempted viene a cero.
 * El que falla se queda corto, asi que vale el mayor. Muchos fallados de
 * antes de 2012 y casi todos los de 2021-22 no traen ninguno de los dos:
 * salen del texto y, como no siempre dice si era un triple, de donde se
 * tiro.
 */
function valorDelTiro(jugada: any): number {
  const valor = Math.max(Number(jugada?.pointsAttempted ?? 0), Number(jugada?.scoreValue ?? 0));
  if (valor) return valor;

  if (/free throw/i.test(jugada?.type?.text ?? '')) return 1;
  if (/three/i.test(jugada?.text ?? '')) return 3;

  // Sin posicion, ESPN manda un numero negativo enorme
  const x = Number(jugada?.coordinate?.x ?? NaN);
  const y = Number(jugada?.coordinate?.y ?? NaN);
  if (!(Math.abs(x) < 100 && Math.abs(y) < 100)) return 2;
  const lado = Math.abs(x - ARO_X);
  return Math.hypot(lado, y) >= ARCO || (lado >= ESQUINA && y <= FONDO_ESQUINA) ? 3 : 2;
}

/** Lo que puede bailar en los puntos sin dar el relato por incompleto. */
const DESFASE_PUNTOS = 5;

/** Intentos con los que se decide si el relato de jugadas esta completo. */
const CLAVES_TIRO = ['fgAttempted', 'fg3Attempted', 'ftAttempted'] as const;

/**
 * Estadisticas de los dos equipos, del partido y de cada cuarto.
 *
 * Los cuartos no los da nadie hechos: se cuentan jugada a jugada. En
 * temporadas antiguas a muchos relatos les faltan tiros, asi que si no se
 * parecen al total se descartan enteros.
 */
function equiposDesdeResumen(datos: any): EquiposPartido | null {
  const abrevPorId = new Map<string, string>();
  const total: Record<string, LineaEquipo> = {};

  for (const equipo of datos?.boxscore?.players ?? []) {
    const id = String(equipo?.team?.id ?? '');
    const abrev = abreviatura(equipo?.team?.abbreviation);
    const bloque = (datos?.boxscore?.teams ?? []).find((t: any) => String(t?.team?.id) === id);
    const suma = totalDeEquipo(equipo, bloque);
    if (!suma) return null;
    abrevPorId.set(id, abrev);
    total[abrev] = suma;
  }

  const [primero, segundo] = [...abrevPorId.values()];
  if (!primero || !segundo) return null;
  const equipos = [primero, segundo];

  const porCuarto: Record<number, Record<string, LineaEquipo>> = {};

  for (const jugada of datos?.plays ?? []) {
    const periodo = Number(jugada?.period?.number ?? 0);
    const abrev = abrevPorId.get(String(jugada?.team?.id ?? ''));
    if (!periodo || !abrev) continue;

    const cuarto = (porCuarto[periodo] ??= {
      [primero]: lineaVacia(),
      [segundo]: lineaVacia(),
    });
    const propio = cuarto[abrev];
    const rival = cuarto[abrev === primero ? segundo : primero];
    if (!propio || !rival) continue;

    const texto = String(jugada?.text ?? '').toLowerCase();
    const tipo = String(jugada?.type?.text ?? '').toLowerCase();
    const anota = !!jugada?.scoringPlay;

    // Un tiro a la desesperada solo cuenta en el box score si entra
    if (jugada?.shootingPlay && (anota || !tipo.includes('heave'))) {
      const intentados = valorDelTiro(jugada);
      if (intentados === 1) {
        propio.ftAttempted += 1;
        if (anota) propio.ftMade += 1;
      } else if (intentados >= 2) {
        propio.fgAttempted += 1;
        if (anota) propio.fgMade += 1;
        if (intentados === 3) {
          propio.fg3Attempted += 1;
          if (anota) propio.fg3Made += 1;
        }
        if (anota && texto.includes('assists')) propio.assists += 1;
        if (!anota && texto.includes('blocks')) rival.blocks += 1;
      }
    }

    // Sin jugador es un rebote de equipo, que el box score no suma
    if (tipo.includes('rebound') && jugada?.participants?.length) {
      if (tipo.includes('offensive')) propio.reboundsOffensive += 1;
      else propio.reboundsDefensive += 1;
    }

    if (tipo.includes('turnover') || tipo === 'traveling') {
      propio.turnovers += 1;
      if (texto.includes('steals')) rival.steals += 1;
    } else if (
      (tipo.includes('foul') || tipo === 'offensive charge') &&
      !tipo.includes('technical')
    ) {
      propio.fouls += 1;
    }
  }

  // Los puntos salen de los tiros, que ya llevan el valor corregido
  for (const cuarto of Object.values(porCuarto)) {
    for (const linea of Object.values(cuarto)) {
      linea.points = 2 * linea.fgMade + linea.fg3Made + linea.ftMade;
    }
  }

  const sumaCuartos = (abrev: string, clave: keyof LineaEquipo) =>
    Object.values(porCuarto).reduce((t, cuarto) => t + (cuarto[abrev]?.[clave] ?? 0), 0);

  // En directo las jugadas y el box score no van acompasados al segundo: se
  // tolera un pequeño desfase antes de dar el relato por incompleto
  const diferencia = (abrev: string, clave: keyof LineaEquipo) =>
    Math.abs(sumaCuartos(abrev, clave) - (total[abrev]?.[clave] ?? 0));
  const completo = equipos.every(
    (abrev) =>
      diferencia(abrev, 'points') <= DESFASE_PUNTOS &&
      CLAVES_TIRO.every(
        (clave) => diferencia(abrev, clave) <= Math.max(3, (total[abrev]?.[clave] ?? 0) * 0.1),
      ),
  );
  if (!completo) return { total, porCuarto: {}, descuadra: false };

  const claves = Object.keys(lineaVacia()) as (keyof LineaEquipo)[];
  const descuadra = equipos.some((abrev) =>
    claves.some((clave) => diferencia(abrev, clave) > 0),
  );

  return { total, porCuarto, descuadra };
}

export async function fetchDesglosePartido(eventId: string): Promise<DesglosePartido> {
  const datos = await pedirEspn<any>(`${BASE_ESPN}/summary?event=${eventId}`);
  return { jugadores: jugadoresPorCuarto(datos), equipos: equiposDesdeResumen(datos) };
}

function jugadoresPorCuarto(datos: any): Record<number, JugadorEnVivoEspn[]> {
  const ficha = new Map<string, { nombre: string; teamAbbr: string }>();
  for (const equipo of datos?.boxscore?.players ?? []) {
    const abrev = abreviatura(equipo?.team?.abbreviation);
    for (const atleta of equipo?.statistics?.[0]?.athletes ?? []) {
      const id = String(atleta?.athlete?.id ?? '');
      if (id) {
        ficha.set(id, {
          nombre: String(atleta?.athlete?.displayName ?? '').trim(),
          teamAbbr: abrev,
        });
      }
    }
  }

  const porCuarto: Record<number, Map<string, JugadorEnVivoEspn>> = {};

  const dame = (periodo: number, id: string) => {
    porCuarto[periodo] ??= new Map();
    const tabla = porCuarto[periodo];
    const guardado = tabla.get(id);
    if (guardado) return guardado;
    const datosJugador = ficha.get(id);
    const nuevo = vacio(id, datosJugador?.nombre ?? '', datosJugador?.teamAbbr ?? '');
    tabla.set(id, nuevo);
    return nuevo;
  };

  for (const jugada of datos?.plays ?? []) {
    const periodo = Number(jugada?.period?.number ?? 0);
    if (!periodo) continue;

    const participantes = jugada?.participants ?? [];
    const principal = String(participantes[0]?.athlete?.id ?? '');
    const secundario = String(participantes[1]?.athlete?.id ?? '');
    const texto = String(jugada?.text ?? '').toLowerCase();
    const tipo = String(jugada?.type?.text ?? '').toLowerCase();
    const anota = !!jugada?.scoringPlay;

    if (anota && principal) {
      dame(periodo, principal).points += valorDelTiro(jugada);
    }

    if (jugada?.shootingPlay && principal && !tipo.includes('heave')) {
      const intentados = valorDelTiro(jugada);
      const tirador = dame(periodo, principal);

      if (intentados === 1) {
        tirador.ftAttempted += 1;
        if (anota) tirador.ftMade += 1;
      } else if (intentados >= 2) {
        tirador.fgAttempted += 1;
        if (anota) tirador.fgMade += 1;
        if (intentados === 3) {
          tirador.fg3Attempted += 1;
          if (anota) tirador.fg3Made += 1;
        }
        if (anota && secundario && texto.includes('assists')) {
          dame(periodo, secundario).assists += 1;
        }
        if (secundario && texto.includes('blocks')) {
          dame(periodo, secundario).blocks += 1;
        }
      }
    }

    if (tipo.includes('rebound') && principal) {
      dame(periodo, principal).rebounds += 1;
    }

    if ((tipo.includes('turnover') || tipo === 'traveling') && principal) {
      dame(periodo, principal).turnovers += 1;
      if (secundario && texto.includes('steals')) {
        dame(periodo, secundario).steals += 1;
      }
    }
  }

  const salida: Record<number, JugadorEnVivoEspn[]> = {};
  for (const [periodo, tabla] of Object.entries(porCuarto)) {
    salida[Number(periodo)] = [...tabla.values()].filter((j) => j.teamAbbr);
  }
  return salida;
}

export async function fetchEventoEspn(
  startsAt: Date,
  homeAbbr: string,
  awayAbbr: string,
): Promise<string | null> {
  const candidatas = [startsAt, new Date(startsAt.getTime() - 24 * 60 * 60 * 1000)];

  for (const fecha of candidatas) {
    const dia =
      `${fecha.getUTCFullYear()}` +
      `${String(fecha.getUTCMonth() + 1).padStart(2, '0')}` +
      `${String(fecha.getUTCDate()).padStart(2, '0')}`;

    const datos = await pedirEspn<any>(`${BASE_ESPN}/scoreboard?dates=${dia}`);

    for (const evento of datos?.events ?? []) {
      const competicion = evento?.competitions?.[0] ?? {};
      const equipos: Record<string, any> = {};
      for (const competidor of competicion?.competitors ?? []) {
        equipos[competidor.homeAway] = competidor;
      }
      const local = abreviatura(equipos.home?.team?.abbreviation);
      const visitante = abreviatura(equipos.away?.team?.abbreviation);
      const casa = local === homeAbbr && visitante === awayAbbr;
      const invertido = local === awayAbbr && visitante === homeAbbr;
      if (casa || invertido) return String(evento.id);
    }
  }

  return null;
}
