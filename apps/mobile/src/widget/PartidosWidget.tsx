'use no memo';

import { PixelRatio } from 'react-native';
import {
  FlexWidget,
  ImageWidget,
  ListWidget,
  SvgWidget,
  TextWidget,
} from 'react-native-android-widget';
import { colors, fontFamily } from '@/constants/theme';
import { textoPeriodo } from '@/lib/directo';
import { addDays, formatDayMonth, formatTime, getWeekdayLabel, isSameDay } from '@/lib/format';
import type { DatosWidget, PartidoWidget } from './datos';
import type { LogosWidget } from './logos';

export const ACTUALIZAR = 'ACTUALIZAR';

const CABECERA = 38;
const LETRA_UNA_LINEA = 17;
const FILA_MINIMA = 28;
const FILA_DOS_LINEAS = 38;
const FILA_GRANDE = 46;
const FILA_MAXIMA = 62;

const ICONO_ACTUALIZAR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${colors.textSecondary}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 6.3"/><path d="M20 4v7h-7"/></svg>`;

type Color = `#${string}`;

const fondo = colors.background as Color;
const linea = colors.border as Color;
const claro = colors.text as Color;
const apagado = colors.textMuted as Color;
const secundario = colors.textSecondary as Color;
const directo = colors.live as Color;

type Medidas = {
  alto: number;
  escala: number;
  unaLinea: boolean;
  logo: number;
  siglas: number;
  puntos: number;
  estado: number;
};

function repartir(partidos: PartidoWidget[], altoWidget: number): Medidas & { cabe: boolean } {
  const escala = Math.max(1, PixelRatio.getFontScale());
  const libre = altoWidget - CABECERA;
  const minima = Math.max(FILA_MINIMA, LETRA_UNA_LINEA * escala * 1.25);
  const ideal = libre / Math.max(1, partidos.length);
  const alto = Math.floor(Math.min(Math.max(ideal, minima), FILA_MAXIMA * escala));
  const base = { alto, escala, cabe: alto * partidos.length <= libre };

  if (alto < FILA_DOS_LINEAS * escala) {
    return { ...base, unaLinea: true, logo: 20, siglas: 13, puntos: LETRA_UNA_LINEA, estado: 11 };
  }
  if (alto < FILA_GRANDE * escala) {
    return { ...base, unaLinea: false, logo: 22, siglas: 14, puntos: 19, estado: 10 };
  }
  return { ...base, unaLinea: false, logo: 24, siglas: 14, puntos: 22, estado: 11 };
}

function textoDia(empieza: Date): string {
  const hoy = new Date();
  if (isSameDay(empieza, hoy)) return 'Hoy';
  if (isSameDay(empieza, addDays(hoy, 1))) return 'Mañana';
  const dia = getWeekdayLabel(empieza);
  return `${dia.charAt(0)}${dia.slice(1).toLowerCase()} ${formatDayMonth(empieza)}`;
}

function textoEstado(partido: PartidoWidget): string {
  if (partido.estado === 'final') return 'Final';
  if (partido.estado === 'scheduled') return textoDia(new Date(partido.empieza));
  return [textoPeriodo(partido.periodo), partido.reloj].filter(Boolean).join(' · ') || 'En vivo';
}

function Equipo({
  equipo,
  logos,
  medidas,
  aLaDerecha,
}: {
  equipo: PartidoWidget['local'];
  logos: LogosWidget;
  medidas: Medidas;
  aLaDerecha: boolean;
}) {
  const imagen = equipo.logo ? logos[equipo.logo] : undefined;
  const logo = imagen ? (
    <ImageWidget
      image={imagen as `data:image${string}`}
      imageWidth={medidas.logo}
      imageHeight={medidas.logo}
    />
  ) : null;
  const siglas = (
    <TextWidget
      text={equipo.siglas}
      maxLines={1}
      style={{
        color: claro,
        fontSize: medidas.siglas,
        fontFamily: fontFamily.semibold,
        marginHorizontal: 8,
      }}
    />
  );

  return (
    <FlexWidget
      style={{
        width: 0,
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: aLaDerecha ? 'flex-end' : 'flex-start',
      }}
    >
      {aLaDerecha ? siglas : logo}
      {aLaDerecha ? logo : siglas}
    </FlexWidget>
  );
}

function Texto({
  texto,
  color,
  letra,
  marcador = false,
  ancho,
}: {
  texto: string;
  color: Color;
  letra: number;
  marcador?: boolean;
  ancho?: number;
}) {
  return (
    <TextWidget
      text={texto}
      maxLines={1}
      style={{
        color,
        fontSize: letra,
        fontFamily: marcador ? fontFamily.condensedHeavy : fontFamily.medium,
        ...(ancho ? { width: ancho, textAlign: 'center' } : {}),
      }}
    />
  );
}

function Centro({ partido, medidas }: { partido: PartidoWidget; medidas: Medidas }) {
  const { visitante, local } = partido;
  const acabado = partido.estado === 'final';
  const porJugar = partido.estado === 'scheduled';
  const hora = formatTime(new Date(partido.empieza));
  const colorDe = (puntos: number, rival: number) => (acabado && puntos < rival ? apagado : claro);
  const colorVisitante = colorDe(visitante.puntos, local.puntos);
  const colorLocal = colorDe(local.puntos, visitante.puntos);
  const colorEstado = partido.estado === 'live' ? directo : secundario;
  const letra = medidas.puntos;

  if (medidas.unaLinea && porJugar) {
    return (
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flexGap: 6 }}>
        <Texto texto={textoEstado(partido)} color={colorEstado} letra={medidas.estado} />
        <Texto texto={hora} color={claro} letra={letra} marcador />
      </FlexWidget>
    );
  }

  if (medidas.unaLinea) {
    const anchoPuntos = Math.round(36 * medidas.escala);
    return (
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Texto
          texto={String(visitante.puntos)}
          color={colorVisitante}
          letra={letra}
          ancho={anchoPuntos}
          marcador
        />
        <Texto
          texto={textoEstado(partido)}
          color={colorEstado}
          letra={medidas.estado}
          ancho={Math.round(68 * medidas.escala)}
        />
        <Texto
          texto={String(local.puntos)}
          color={colorLocal}
          letra={letra}
          ancho={anchoPuntos}
          marcador
        />
      </FlexWidget>
    );
  }

  return (
    <FlexWidget style={{ flexDirection: 'column', alignItems: 'center' }}>
      {porJugar ? (
        <Texto texto={hora} color={claro} letra={letra} marcador />
      ) : (
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Texto texto={String(visitante.puntos)} color={colorVisitante} letra={letra} marcador />
          <TextWidget text="-" style={{ color: apagado, fontSize: 18, marginHorizontal: 6 }} />
          <Texto texto={String(local.puntos)} color={colorLocal} letra={letra} marcador />
        </FlexWidget>
      )}
      <Texto texto={textoEstado(partido)} color={colorEstado} letra={medidas.estado} />
    </FlexWidget>
  );
}

function Fila({
  partido,
  logos,
  medidas,
}: {
  partido: PartidoWidget;
  logos: LogosWidget;
  medidas: Medidas;
}) {
  const { visitante, local } = partido;
  const estado = textoEstado(partido);

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: `nbascores://game/${partido.id}` }}
      accessibilityLabel={
        partido.estado === 'scheduled'
          ? `${visitante.siglas} contra ${local.siglas}, ${estado} a las ${formatTime(new Date(partido.empieza))}`
          : `${visitante.siglas} ${visitante.puntos}, ${local.siglas} ${local.puntos}, ${estado}`
      }
      style={{
        width: 'match_parent',
        height: medidas.alto,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        borderTopWidth: 1,
        borderTopColor: linea,
      }}
    >
      <Equipo equipo={visitante} logos={logos} medidas={medidas} aLaDerecha={false} />
      <Centro partido={partido} medidas={medidas} />
      <Equipo equipo={local} logos={logos} medidas={medidas} aLaDerecha />
    </FlexWidget>
  );
}

function Mensaje({ texto }: { texto: string }) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        width: 'match_parent',
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 20,
      }}
    >
      <TextWidget
        text={texto}
        style={{
          color: secundario,
          fontSize: 13,
          fontFamily: fontFamily.medium,
          textAlign: 'center',
        }}
      />
    </FlexWidget>
  );
}

export function PartidosWidget({
  datos,
  alto,
  actualizando = false,
}: {
  datos: DatosWidget | null;
  alto: number;
  actualizando?: boolean;
}) {
  const partidos = datos?.partidos ?? [];
  const { cabe, ...medidas } = repartir(partidos, alto);
  const filas = partidos.map((partido) => (
    <Fila key={partido.id} partido={partido} logos={datos?.logos ?? {}} medidas={medidas} />
  ));

  return (
    <FlexWidget
      style={{
        width: 'match_parent',
        height: 'match_parent',
        flexDirection: 'column',
        backgroundColor: fondo,
        borderRadius: 20,
      }}
    >
      <FlexWidget
        style={{
          width: 'match_parent',
          height: CABECERA,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <FlexWidget
          clickAction="OPEN_APP"
          style={{
            flex: 1,
            height: 'match_parent',
            justifyContent: 'center',
            paddingLeft: 14,
          }}
        >
          <TextWidget
            text={datos?.hayFavoritos ? 'Tus partidos' : 'Partidos'}
            maxLines={1}
            style={{ color: claro, fontSize: 14, fontFamily: fontFamily.semibold }}
          />
        </FlexWidget>
        <FlexWidget
          clickAction={ACTUALIZAR}
          accessibilityLabel="Actualizar"
          style={{
            height: 'match_parent',
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 14,
          }}
        >
          <TextWidget
            text={
              actualizando ? 'Actualizando…' : datos ? formatTime(new Date(datos.actualizado)) : ''
            }
            maxLines={1}
            style={{
              color: apagado,
              fontSize: 11,
              fontFamily: fontFamily.medium,
              marginRight: 6,
            }}
          />
          <SvgWidget svg={ICONO_ACTUALIZAR} style={{ width: 16, height: 16 }} />
        </FlexWidget>
      </FlexWidget>
      {filas.length > 0 ? (
        cabe ? (
          <FlexWidget style={{ width: 'match_parent', flexDirection: 'column' }}>
            {filas}
          </FlexWidget>
        ) : (
          <ListWidget>{filas}</ListWidget>
        )
      ) : (
        <Mensaje
          texto={
            datos
              ? 'No hay partidos hoy ni mañana'
              : actualizando
                ? 'Cargando partidos…'
                : 'No se han podido cargar los partidos'
          }
        />
      )}
    </FlexWidget>
  );
}
