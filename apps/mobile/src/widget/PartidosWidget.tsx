'use no memo';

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

const LOGO = 24;

const ICONO_ACTUALIZAR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${colors.textSecondary}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 6.3"/><path d="M20 4v7h-7"/></svg>`;

type Color = `#${string}`;

const fondo = colors.background as Color;
const linea = colors.border as Color;
const claro = colors.text as Color;
const apagado = colors.textMuted as Color;
const secundario = colors.textSecondary as Color;
const directo = colors.live as Color;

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
  aLaDerecha,
}: {
  equipo: PartidoWidget['local'];
  logos: LogosWidget;
  aLaDerecha: boolean;
}) {
  const imagen = equipo.logo ? logos[equipo.logo] : undefined;
  const logo = imagen ? (
    <ImageWidget image={imagen as `data:image${string}`} imageWidth={LOGO} imageHeight={LOGO} />
  ) : null;
  const siglas = (
    <TextWidget
      text={equipo.siglas}
      maxLines={1}
      style={{
        color: claro,
        fontSize: 14,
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

function Puntos({ puntos, pierde }: { puntos: number; pierde: boolean }) {
  return (
    <TextWidget
      text={String(puntos)}
      maxLines={1}
      style={{
        color: pierde ? apagado : claro,
        fontSize: 22,
        fontFamily: fontFamily.condensedHeavy,
      }}
    />
  );
}

function Fila({ partido, logos }: { partido: PartidoWidget; logos: LogosWidget }) {
  const { visitante, local } = partido;
  const acabado = partido.estado === 'final';
  const porJugar = partido.estado === 'scheduled';
  const estado = textoEstado(partido);
  const hora = formatTime(new Date(partido.empieza));

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: `nbascores://game/${partido.id}` }}
      accessibilityLabel={
        porJugar
          ? `${visitante.siglas} contra ${local.siglas}, ${estado} a las ${hora}`
          : `${visitante.siglas} ${visitante.puntos}, ${local.siglas} ${local.puntos}, ${estado}`
      }
      style={{
        width: 'match_parent',
        height: 52,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        borderTopWidth: 1,
        borderTopColor: linea,
      }}
    >
      <Equipo equipo={visitante} logos={logos} aLaDerecha={false} />
      <FlexWidget style={{ flexDirection: 'column', alignItems: 'center' }}>
        {porJugar ? (
          <TextWidget
            text={hora}
            maxLines={1}
            style={{ color: claro, fontSize: 22, fontFamily: fontFamily.condensedHeavy }}
          />
        ) : (
          <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Puntos puntos={visitante.puntos} pierde={acabado && visitante.puntos < local.puntos} />
            <TextWidget text="-" style={{ color: apagado, fontSize: 18, marginHorizontal: 6 }} />
            <Puntos puntos={local.puntos} pierde={acabado && local.puntos < visitante.puntos} />
          </FlexWidget>
        )}
        <TextWidget
          text={estado}
          maxLines={1}
          style={{
            color: partido.estado === 'live' ? directo : secundario,
            fontSize: 11,
            fontFamily: fontFamily.medium,
          }}
        />
      </FlexWidget>
      <Equipo equipo={local} logos={logos} aLaDerecha />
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
  actualizando = false,
}: {
  datos: DatosWidget | null;
  actualizando?: boolean;
}) {
  const partidos = datos?.partidos ?? [];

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
          height: 40,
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
      {partidos.length > 0 ? (
        <ListWidget>
          {partidos.map((partido) => (
            <Fila key={partido.id} partido={partido} logos={datos?.logos ?? {}} />
          ))}
        </ListWidget>
      ) : (
        <Mensaje
          texto={
            datos
              ? 'No hay partidos en los próximos días'
              : actualizando
                ? 'Cargando partidos…'
                : 'No se han podido cargar los partidos'
          }
        />
      )}
    </FlexWidget>
  );
}
