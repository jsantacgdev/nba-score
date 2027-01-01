import { tituloLesion } from './lesiones.ts';

export type Alerta = {
  id: number;
  player_id: string;
  kind:
    | 'out'
    | 'move'
    | 'trade'
    | 'signing'
    | 'extension'
    | 'renewal'
    | 'rookie'
    | 'claim'
    | 'waive';
  from_team_id: string | null;
  to_team_id: string | null;
  deal_id: string | null;
  injury_type: string | null;
  injury_side: string | null;
  injury_status: string | null;
  return_date: string | null;
};

export type Ficha = { nombre: string; team_id: string | null; minutos: number };

export type Seguidos = { team_ids: string[]; player_ids: string[] };

export type Aviso = { title: string; body: string; data: Record<string, string> };

type Datos = { fichas: Map<string, Ficha>; equipos: Map<string, string>; hoy: string };

const MINUTOS_CLAVE = 30;

export function avisosPara(seguidos: Seguidos, alertas: Alerta[], datos: Datos): Aviso[] {
  const grupos = new Map<string, Alerta[]>();
  for (const alerta of alertas) {
    if (!interesa(seguidos, alerta, datos)) continue;
    const clave = claveGrupo(alerta, datos);
    grupos.set(clave, [...(grupos.get(clave) ?? []), alerta]);
  }
  return [...grupos.values()].map((grupo) => redactar(seguidos, grupo, datos));
}

function esTraspaso(a: Alerta): boolean {
  return a.kind === 'trade' || (a.kind === 'move' && !!a.from_team_id);
}

function interesa(seguidos: Seguidos, a: Alerta, { fichas }: Datos): boolean {
  const ficha = fichas.get(a.player_id);
  if (!ficha) return false;
  if (seguidos.player_ids.includes(a.player_id)) return true;

  const equipos = a.kind === 'out' ? [ficha.team_id] : [a.from_team_id, a.to_team_id];
  const sigueEquipo = equipos.some((id) => id && seguidos.team_ids.includes(id));
  return sigueEquipo && (esTraspaso(a) || ficha.minutos >= MINUTOS_CLAVE);
}

function claveGrupo(a: Alerta, { fichas }: Datos): string {
  if (a.kind === 'out') return `out:${fichas.get(a.player_id)?.team_id ?? a.player_id}`;
  if (a.kind === 'trade' && a.deal_id) return `deal:${a.deal_id}`;
  if (esTraspaso(a)) return `pair:${[a.from_team_id, a.to_team_id].sort().join('-')}`;
  return `id:${a.id}`;
}

function redactar(seguidos: Seguidos, grupo: Alerta[], datos: Datos): Aviso {
  const [primera] = grupo;
  if (primera.kind === 'out') return redactarBajas(grupo, datos);
  if (grupo.length === 1) return redactarMovimiento(primera, datos);
  return redactarTraspaso(seguidos, grupo, datos);
}

function redactarBajas(grupo: Alerta[], { fichas, equipos, hoy }: Datos): Aviso {
  const [a] = grupo;
  const { nombre, team_id } = fichas.get(a.player_id)!;
  const equipo = team_id ? equipos.get(team_id) : undefined;

  if (grupo.length > 1) {
    return {
      title: `Bajas en los ${equipo}`,
      body: grupo
        .map((b) => `${fichas.get(b.player_id)!.nombre}: ${motivo(b).toLowerCase()}`)
        .join('\n'),
      data: { teamId: team_id! },
    };
  }

  const vuelta =
    a.return_date && a.return_date > hoy ? `Vuelta prevista ${fecha(a.return_date)}` : undefined;
  return {
    title: `${nombre}, ${estado(a)}`,
    body: [equipo, motivo(a), vuelta].filter(Boolean).join(' · '),
    data: { playerId: a.player_id },
  };
}

function estado(a: Alerta): string {
  if (a.injury_status === 'Suspension') return 'suspendido';
  if (a.injury_status === 'Out For Season') return 'baja toda la temporada';
  return 'baja';
}

function motivo(a: Alerta): string {
  const titulo = tituloLesion(a.injury_type ?? undefined, a.injury_side ?? undefined);
  return titulo.startsWith('Sin especificar') ? 'Motivo sin especificar' : titulo;
}

function fecha(iso: string): string {
  return iso.slice(0, 10).split('-').reverse().join('/');
}

function redactarMovimiento(a: Alerta, { fichas, equipos }: Datos): Aviso {
  const { nombre } = fichas.get(a.player_id)!;
  const desde = a.from_team_id ? equipos.get(a.from_team_id) : undefined;
  const hasta = a.to_team_id ? equipos.get(a.to_team_id) : undefined;
  const aviso = (title: string, body: string): Aviso => ({
    title,
    body,
    data: { playerId: a.player_id },
  });

  switch (a.kind) {
    case 'trade':
      return aviso(
        `${nombre}, traspasado a los ${hasta}`,
        desde ? `Deja los ${desde}` : 'Traspaso',
      );
    case 'move':
      return aviso(
        `${nombre}, a los ${hasta}`,
        ['Ya está en su plantilla', desde && `Antes, en los ${desde}`].filter(Boolean).join(' · '),
      );
    case 'claim':
      return aviso(`${nombre}, a los ${hasta}`, 'Reclamado tras ser cortado');
    case 'extension':
      return aviso(`${nombre} amplía su contrato`, `Sigue en los ${hasta}`);
    case 'renewal':
      return aviso(`${nombre} renueva`, `Sigue en los ${hasta}`);
    case 'rookie':
      return aviso(`${nombre} firma con los ${hasta}`, 'Contrato de novato');
    case 'waive':
      return aviso(`${nombre}, cortado`, `Deja los ${desde}`);
    default:
      return aviso(`${nombre} ficha por los ${hasta}`, 'Fichaje');
  }
}

function redactarTraspaso(
  seguidos: Seguidos,
  grupo: Alerta[],
  { fichas, equipos }: Datos,
): Aviso {
  const destinos = new Map<string, string[]>();
  for (const a of grupo) {
    const nombres = destinos.get(a.to_team_id!) ?? [];
    destinos.set(a.to_team_id!, [...nombres, fichas.get(a.player_id)!.nombre]);
  }
  const implicados = [
    ...new Set(grupo.flatMap((a) => [a.to_team_id, a.from_team_id]).filter((id) => id !== null)),
  ];

  const dealId = grupo[0].deal_id;
  const teamId = implicados.find((id) => seguidos.team_ids.includes(id)) ?? implicados[0];
  const data: Record<string, string> = dealId ? { dealId } : { teamId };

  if (grupo[0].kind === 'move' && destinos.size === 1) {
    const [[destino, nombres]] = destinos;
    return {
      title: `${enumerar(nombres)}, a los ${equipos.get(destino)}`,
      body: `Ya están en su plantilla · Antes, en los ${equipos.get(grupo[0].from_team_id!)}`,
      data,
    };
  }

  return {
    title: `Traspaso entre ${enumerar(implicados.map((id) => equipos.get(id) ?? ''))}`,
    body: [...destinos]
      .map(([id, nombres]) => `A los ${equipos.get(id)}: ${enumerar(nombres)}`)
      .join('\n'),
    data,
  };
}

function enumerar(partes: string[]): string {
  if (partes.length < 2) return partes.join('');
  return `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`;
}
