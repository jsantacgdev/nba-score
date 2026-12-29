import { abreviatura, valorDelTiro } from '@/lib/espn';
import type { Canasta, Evolucion, ResumenEvolucion, TipoCanasta } from '@/types/domain';

const CUARTO = 12 * 60;
const PRORROGA = 5 * 60;

/** Segundo de partido en el que empieza un periodo. */
export function inicioDePeriodo(periodo: number): number {
  return periodo <= 4 ? (periodo - 1) * CUARTO : 4 * CUARTO + (periodo - 5) * PRORROGA;
}

export function finDePeriodo(periodo: number): number {
  return inicioDePeriodo(periodo) + (periodo <= 4 ? CUARTO : PRORROGA);
}

/** "5:12" o, en el último minuto, "45.3": lo que queda de periodo. */
function segundosDeReloj(reloj: string): number {
  const [a, b] = reloj.split(':');
  return b === undefined ? Number(a) || 0 : Number(a) * 60 + Number(b);
}

function momento(jugada: any): number {
  const periodo = Number(jugada?.period?.number ?? 1);
  const queda = segundosDeReloj(String(jugada?.clock?.displayValue ?? '0'));
  return Math.max(inicioDePeriodo(periodo), finDePeriodo(periodo) - queda);
}

function tipoDeCanasta(tipo: string, puntos: number): TipoCanasta {
  if (puntos === 1) return 'libre';
  if (puntos === 3) return 'triple';
  if (/dunk/i.test(tipo)) return 'mate';
  if (/layup|finger roll/i.test(tipo)) return 'bandeja';
  if (/hook/i.test(tipo)) return 'gancho';
  if (/tip/i.test(tipo)) return 'palmeo';
  return 'tiro';
}

const METROS_POR_PIE = 0.3048;

/**
 * Cómo se movió el marcador, canasta a canasta.
 *
 * Sale del relato de ESPN, donde cada jugada lleva el marcador que deja. Si
 * un partido acabado no termina en su resultado, el relato está incompleto y
 * no se cuenta nada.
 */
export function evolucionDesdeResumen(datos: any): Evolucion | null {
  const competicion = datos?.header?.competitions?.[0];
  const lado = (cual: string) =>
    (competicion?.competitors ?? []).find((c: any) => c?.homeAway === cual);
  const equipoLocal = lado('home');
  const equipoVisitante = lado('away');
  const jugadas: any[] = datos?.plays ?? [];
  if (!equipoLocal || !equipoVisitante || !jugadas.length) return null;

  const local = abreviatura(equipoLocal.team?.abbreviation);
  const visitante = abreviatura(equipoVisitante.team?.abbreviation);

  const nombres = new Map<string, string>();
  for (const equipo of datos?.boxscore?.players ?? []) {
    for (const atleta of equipo?.statistics?.[0]?.athletes ?? []) {
      const nombre = String(atleta?.athlete?.displayName ?? '').trim();
      if (nombre) nombres.set(String(atleta.athlete.id), nombre);
    }
  }

  // ESPN da la probabilidad de ganar tras cada jugada: lo que cambia con
  // una canasta mide cuánto pesó. No la hay antes de 2017-18.
  const giros = new Map<string, number>();
  let anterior: number | undefined;
  for (const paso of datos?.winprobability ?? []) {
    const ahora = Number(paso?.homeWinPercentage);
    if (!Number.isFinite(ahora)) continue;
    if (anterior !== undefined) giros.set(String(paso.playId), ahora - anterior);
    anterior = ahora;
  }

  const canastas: Canasta[] = [];
  for (const jugada of jugadas) {
    if (!jugada?.scoringPlay) continue;
    const marcador = {
      local: Number(jugada.homeScore ?? 0),
      visitante: Number(jugada.awayScore ?? 0),
    };

    // Una canasta anulada deja un marcador más bajo que el de antes: lo que
    // venía por encima no cuenta
    let previa = canastas.at(-1);
    while (previa && (previa.local > marcador.local || previa.visitante > marcador.visitante)) {
      canastas.pop();
      previa = canastas.at(-1);
    }

    const sumaLocal = marcador.local - (previa?.local ?? 0);
    const sumaVisitante = marcador.visitante - (previa?.visitante ?? 0);
    if (sumaLocal + sumaVisitante <= 0) continue;

    const deCasa = sumaLocal > sumaVisitante;
    const sumados = Math.max(sumaLocal, sumaVisitante);
    const puntos = sumados <= 3 ? sumados : valorDelTiro(jugada);
    const texto = String(jugada.text ?? '');
    const pies = Number(/(\d+)-foot/.exec(texto)?.[1] ?? NaN);
    const giro = giros.get(String(jugada.id));
    const [tirador, asistente] = (jugada.participants ?? []).map((p: any) =>
      String(p?.athlete?.id ?? ''),
    );

    canastas.push({
      id: String(jugada.id),
      periodo: Number(jugada.period?.number ?? 1),
      reloj: String(jugada.clock?.displayValue ?? ''),
      segundo: momento(jugada),
      ...marcador,
      equipo: deCasa ? local : visitante,
      puntos,
      tipo: tipoDeCanasta(String(jugada.type?.text ?? ''), puntos),
      metros: puntos > 1 && pies > 0 ? pies * METROS_POR_PIE : undefined,
      jugador: nombres.get(tirador ?? '') ?? /^(.+?) makes /.exec(texto)?.[1] ?? '',
      asistente: /assists/i.test(texto) ? nombres.get(asistente ?? '') : undefined,
      giro: giro === undefined ? undefined : deCasa ? giro : -giro,
    });
  }

  const ultima = canastas.at(-1);
  if (!ultima) return null;

  const acabado = competicion?.status?.type?.completed === true;
  if (
    acabado &&
    (ultima.local !== Number(equipoLocal.score) || ultima.visitante !== Number(equipoVisitante.score))
  ) {
    return null;
  }

  const periodos = jugadas.reduce((n, j) => Math.max(n, Number(j?.period?.number ?? 0)), 1);
  return {
    local,
    visitante,
    canastas,
    periodos,
    jugado: acabado ? finDePeriodo(periodos) : momento(jugadas.at(-1)),
    acabado,
  };
}

/** En pista neutral ESPN puede dar el partido con local y visitante al revés. */
export function orientar(evolucion: Evolucion, local: string): Evolucion {
  if (evolucion.local === local || evolucion.visitante !== local) return evolucion;
  return {
    ...evolucion,
    local: evolucion.visitante,
    visitante: evolucion.local,
    canastas: evolucion.canastas.map((c) => ({ ...c, local: c.visitante, visitante: c.local })),
  };
}

/** Ventajas, parciales y tiempo por delante, del partido o de un periodo. */
export function resumirEvolucion(evolucion: Evolucion, periodo: number | null): ResumenEvolucion {
  const desde = periodo === null ? 0 : inicioDePeriodo(periodo);
  const hasta = Math.min(
    evolucion.jugado,
    periodo === null ? finDePeriodo(evolucion.periodos) : finDePeriodo(periodo),
  );
  const canastas = evolucion.canastas.filter((c) => periodo === null || c.periodo === periodo);
  const previa =
    periodo === null ? undefined : evolucion.canastas.filter((c) => c.periodo < periodo).at(-1);

  const nuevo = () => ({ ventaja: 0, parcial: 0, delante: 0 });
  const resumen: ResumenEvolucion = {
    local: nuevo(),
    visitante: nuevo(),
    empates: 0,
    cambios: 0,
  };

  let diferencia = (previa?.local ?? 0) - (previa?.visitante ?? 0);
  let lider = Math.sign(diferencia);
  let segundo = desde;
  let marcador = { local: previa?.local ?? 0, visitante: previa?.visitante ?? 0 };
  let racha = { local: 0, visitante: 0 };

  const avanzar = (t: number) => {
    const quien = diferencia > 0 ? resumen.local : diferencia < 0 ? resumen.visitante : null;
    if (quien) quien.delante += Math.max(0, t - segundo);
    segundo = Math.max(segundo, t);
  };
  const apuntarVentaja = () => {
    if (diferencia > 0) resumen.local.ventaja = Math.max(resumen.local.ventaja, diferencia);
    else resumen.visitante.ventaja = Math.max(resumen.visitante.ventaja, -diferencia);
  };
  apuntarVentaja();

  for (const c of canastas) {
    avanzar(c.segundo);
    diferencia = c.local - c.visitante;
    apuntarVentaja();

    if (diferencia === 0) resumen.empates += 1;
    else {
      if (lider !== 0 && Math.sign(diferencia) !== lider) resumen.cambios += 1;
      lider = Math.sign(diferencia);
    }

    // Con lo que sube el marcador y no con los puntos de la canasta: a los
    // relatos antiguos les falta alguna
    const sumaLocal = c.local - marcador.local;
    const sumaVisitante = c.visitante - marcador.visitante;
    racha = {
      local: sumaVisitante > 0 ? 0 : racha.local + sumaLocal,
      visitante: sumaLocal > 0 ? 0 : racha.visitante + sumaVisitante,
    };
    marcador = { local: c.local, visitante: c.visitante };
    resumen.local.parcial = Math.max(resumen.local.parcial, racha.local);
    resumen.visitante.parcial = Math.max(resumen.visitante.parcial, racha.visitante);
  }
  avanzar(hasta);

  return resumen;
}

const CLAVES = 5;
/** Por debajo de esto una canasta no cambió nada, aunque sea la que más. */
const GIRO_MINIMO = 0.03;
const FINAL_APRETADO = 5 * 60;

/**
 * Las canastas que más pesaron: las que más movieron la probabilidad de
 * ganar. En los partidos que no la traen, las que empataron o cambiaron el
 * liderazgo en los últimos cinco minutos.
 */
export function canastasClave(evolucion: Evolucion): Canasta[] {
  const { canastas } = evolucion;
  const conGiro = canastas.filter((c) => (c.giro ?? 0) >= GIRO_MINIMO);

  if (canastas.some((c) => c.giro !== undefined)) {
    return [...conGiro]
      .sort((a, b) => (b.giro ?? 0) - (a.giro ?? 0))
      .slice(0, CLAVES)
      .sort((a, b) => a.segundo - b.segundo);
  }

  const tramo = finDePeriodo(Math.max(4, evolucion.periodos)) - FINAL_APRETADO;
  return canastas
    .filter((c, i) => {
      const antes = canastas[i - 1];
      if (c.segundo < tramo || !antes) return false;
      const signo = Math.sign(c.local - c.visitante);
      return signo !== Math.sign(antes.local - antes.visitante);
    })
    .slice(-CLAVES);
}

/** Los tiros libres seguidos de un jugador, en una sola fila. */
export function agruparLibres(canastas: Canasta[]): (Canasta & { libres?: number })[] {
  const filas: (Canasta & { libres?: number })[] = [];
  for (const c of canastas) {
    const previa = filas.at(-1);
    if (
      previa &&
      c.tipo === 'libre' &&
      previa.tipo === 'libre' &&
      previa.jugador === c.jugador &&
      previa.segundo === c.segundo
    ) {
      filas[filas.length - 1] = { ...c, id: previa.id, libres: (previa.libres ?? 1) + 1 };
    } else {
      filas.push(c);
    }
  }
  return filas;
}
