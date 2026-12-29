import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Line, Path, Text as SvgText } from 'react-native-svg';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { coloresEnfrentados, withAlpha } from '@/constants/teamColors';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';
import {
  agruparLibres,
  canastasClave,
  finDePeriodo,
  inicioDePeriodo,
  orientar,
  resumirEvolucion,
} from '@/lib/evolucion';
import type { Canasta, Evolucion, Team, TipoCanasta } from '@/types/domain';

type Props = {
  home: Team;
  away: Team;
  data?: Evolucion | null;
  /** Cuarto elegido, o null para el partido entero. */
  cuarto: number | null;
  isLoading: boolean;
  isError: boolean;
};

type Colores = { visitante: string; local: string };

/**
 * Cómo fue el partido: la ventaja minuto a minuto, los parciales y las
 * canastas. El visitante va arriba y a la izquierda, como en el marcador.
 */
export function EvolucionPartido({ home, away, data, cuarto, isLoading, isError }: Props) {
  const evolucion = useMemo(
    () => (data ? orientar(data, home.abbreviation) : null),
    [data, home.abbreviation],
  );

  if (isLoading) return <LoadingState message="Cargando el partido..." compact />;

  if (!evolucion) {
    return (
      <EmptyState
        icon="pulse-outline"
        title="Sin evolución del partido"
        message={
          isError
            ? 'No se ha podido cargar. Se volverá a intentar en unos segundos.'
            : 'El relato de jugadas de este partido no está o está incompleto.'
        }
        compact
      />
    );
  }

  const colores = coloresEnfrentados(away.abbreviation, home.abbreviation);
  const resumen = resumirEvolucion(evolucion, cuarto);
  const enJuego = !evolucion.acabado;

  const delPeriodo = evolucion.canastas.filter((c) => c.periodo === cuarto);
  const ultimas = agruparLibres(evolucion.canastas).slice(-ULTIMAS).reverse();
  const claves = canastasClave(evolucion);

  return (
    <View>
      <Grafica
        // Al cambiar de tramo el punto señalado ya no existe
        key={cuarto ?? 'partido'}
        evolucion={evolucion}
        cuarto={cuarto}
        colores={colores}
      />

      <View style={styles.tabla}>
        <Fila
          label="Máxima ventaja"
          izquierda={resumen.visitante.ventaja}
          derecha={resumen.local.ventaja}
        />
        <View style={styles.separador} />
        <Fila
          label="Mejor parcial"
          izquierda={resumen.visitante.parcial}
          derecha={resumen.local.parcial}
          escribir={(n) => `${n}-0`}
        />
        <View style={styles.separador} />
        <Fila
          label="Tiempo por delante"
          izquierda={resumen.visitante.delante}
          derecha={resumen.local.delante}
          escribir={minutosYSegundos}
        />
        <View style={styles.separador} />
        <Text style={styles.cambios}>
          {plural(resumen.cambios, 'cambio de líder', 'cambios de líder')} ·{' '}
          {plural(resumen.empates, 'empate', 'empates')}
        </Text>
      </View>

      {cuarto !== null ? (
        <Lista
          titulo="Canastas"
          canastas={agruparLibres(delPeriodo)}
          colores={colores}
          local={home}
        />
      ) : (
        <>
          {enJuego && (
            <Lista
              titulo="Últimas canastas"
              canastas={ultimas}
              colores={colores}
              local={home}
              conPeriodo
            />
          )}
          {claves.length > 0 && (
            <Lista
              titulo="Canastas clave"
              canastas={claves}
              colores={colores}
              local={home}
              conPeriodo
              nota={
                claves.some((c) => c.giro !== undefined)
                  ? 'Las que más movieron la probabilidad de ganar, según ESPN.'
                  : undefined
              }
            />
          )}
        </>
      )}
    </View>
  );
}

const ULTIMAS = 6;

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

function minutosYSegundos(segundos: number): string {
  const total = Math.round(segundos);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

const nombrePeriodo = (p: number) => (p > 4 ? `PR${p - 4}` : `Q${p}`);

const ALTO = 200;
const MARGEN_EJE = 28;
const MARGEN_PIE = 20;
/** Sin esto una ventaja de dos puntos llenaría la gráfica. */
const VENTAJA_MINIMA = 8;

function Grafica({
  evolucion,
  cuarto,
  colores,
}: {
  evolucion: Evolucion;
  cuarto: number | null;
  colores: Colores;
}) {
  const [ancho, setAncho] = useState(0);
  const [dedo, setDedo] = useState<number | null>(null);

  const desde = cuarto === null ? 0 : inicioDePeriodo(cuarto);
  const hasta = finDePeriodo(cuarto ?? Math.max(4, evolucion.periodos));
  const jugado = Math.min(evolucion.jugado, hasta);

  // Ventaja del visitante hacia arriba: diferencia y segundo de cada escalón
  const previa = evolucion.canastas.filter((c) => c.segundo <= desde && c.periodo < (cuarto ?? 1));
  const inicial = previa.at(-1);
  const tramo = evolucion.canastas.filter((c) => cuarto === null || c.periodo === cuarto);
  const pasos = [
    { segundo: desde, valor: inicial ? inicial.visitante - inicial.local : 0 },
    ...tramo.map((c) => ({ segundo: c.segundo, valor: c.visitante - c.local })),
  ];

  const arriba = Math.max(VENTAJA_MINIMA, ...pasos.map((p) => p.valor));
  const abajo = Math.max(VENTAJA_MINIMA, ...pasos.map((p) => -p.valor));

  const anchoUtil = Math.max(0, ancho - MARGEN_EJE);
  const altoUtil = ALTO - MARGEN_PIE;
  const x = (segundo: number) => ((segundo - desde) / (hasta - desde)) * anchoUtil;
  const y = (valor: number) => ((arriba - valor) / (arriba + abajo)) * altoUtil;

  const escalones = (limitar: (v: number) => number) => {
    let trazo = '';
    pasos.forEach((p, i) => {
      const alto = y(limitar(p.valor));
      trazo += i === 0 ? `M${x(p.segundo)} ${alto}` : `H${x(p.segundo)}V${alto}`;
    });
    return `${trazo}H${x(jugado)}`;
  };
  const area = (limitar: (v: number) => number) => `${escalones(limitar)}V${y(0)}H${x(desde)}Z`;
  const positivo = (v: number) => Math.max(0, v);
  const negativo = (v: number) => Math.min(0, v);

  const salto = Math.max(arriba, abajo) > 25 ? 20 : 10;
  const guias: number[] = [];
  for (let v = salto; v <= Math.max(arriba, abajo); v += salto) {
    if (v <= arriba) guias.push(v);
    if (v <= abajo) guias.push(-v);
  }

  const periodos = Array.from(
    { length: cuarto === null ? Math.max(4, evolucion.periodos) : 0 },
    (_, i) => i + 1,
  );

  const señalar = (posicion: number) => {
    const segundo = desde + (posicion / anchoUtil) * (hasta - desde);
    setDedo(Math.min(jugado, Math.max(desde, segundo)));
  };
  // Sin distancia mínima la gráfica se queda el dedo antes que la pantalla, que
  // así no se desplaza hasta soltarlo
  const seguirDedo = Gesture.Pan()
    .minDistance(0)
    .runOnJS(true)
    .onBegin((e) => señalar(e.x))
    .onUpdate((e) => señalar(e.x))
    .onFinalize(() => setDedo(null));

  const enDedo =
    dedo === null ? undefined : (tramo.filter((c) => c.segundo <= dedo).at(-1) ?? inicial);
  const marcador = enDedo ?? { local: 0, visitante: 0 };

  const maxima = Math.max(...pasos.map((p) => Math.abs(p.valor)));

  return (
    <View style={styles.grafica}>
      <View style={styles.leyenda}>
        {dedo === null ? (
          <>
            <Text style={styles.leyendaTitulo}>Ventaja</Text>
            <Text style={styles.leyendaAyuda}>Toca para ver el momento</Text>
          </>
        ) : (
          <>
            <Text style={styles.leyendaTitulo}>
              {evolucion.visitante} {marcador.visitante} – {marcador.local} {evolucion.local}
            </Text>
            <Text style={styles.leyendaAyuda}>{momentoLegible(dedo, evolucion.periodos)}</Text>
          </>
        )}
      </View>

      <GestureDetector gesture={seguirDedo}>
        <View
          style={styles.lienzo}
          onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Gráfica de la ventaja entre ${evolucion.visitante} y ${evolucion.local}. La mayor fue de ${maxima} puntos.`}
        >
          {ancho > 0 && (
            <View pointerEvents="none">
              <Svg width={ancho} height={ALTO}>
                {guias.map((v) => (
                  <Line
                    key={v}
                    x1={0}
                    x2={anchoUtil}
                    y1={y(v)}
                    y2={y(v)}
                    stroke={colors.border}
                    strokeWidth={1}
                    strokeDasharray="3 4"
                  />
                ))}
                {guias.map((v) => (
                  <SvgText
                    key={`t${v}`}
                    x={ancho}
                    y={y(v) + 4}
                    fill={colors.textMuted}
                    fontSize={11}
                    fontFamily={fontFamily.medium}
                    textAnchor="end"
                  >
                    {`+${Math.abs(v)}`}
                  </SvgText>
                ))}

                {periodos.slice(1).map((p) => (
                  <Line
                    key={p}
                    x1={x(inicioDePeriodo(p))}
                    x2={x(inicioDePeriodo(p))}
                    y1={0}
                    y2={altoUtil}
                    stroke={colors.border}
                    strokeWidth={1}
                  />
                ))}
                {periodos.map((p) => (
                  <SvgText
                    key={`p${p}`}
                    x={x((inicioDePeriodo(p) + finDePeriodo(p)) / 2)}
                    y={ALTO - 4}
                    fill={colors.textMuted}
                    fontSize={11}
                    fontFamily={fontFamily.medium}
                    textAnchor="middle"
                  >
                    {nombrePeriodo(p)}
                  </SvgText>
                ))}

                <Path d={area(positivo)} fill={withAlpha(colores.visitante, 0.28)} />
                <Path d={area(negativo)} fill={withAlpha(colores.local, 0.28)} />
                <Path
                  d={escalones(positivo)}
                  stroke={colores.visitante}
                  strokeWidth={2}
                  fill="none"
                />
                <Path d={escalones(negativo)} stroke={colores.local} strokeWidth={2} fill="none" />
                <Line
                  x1={0}
                  x2={anchoUtil}
                  y1={y(0)}
                  y2={y(0)}
                  stroke={colors.borderStrong}
                  strokeWidth={2}
                />

                {dedo !== null && (
                  <Line
                    x1={x(dedo)}
                    x2={x(dedo)}
                    y1={0}
                    y2={altoUtil}
                    stroke={colors.text}
                    strokeWidth={1}
                  />
                )}
              </Svg>
              <Text style={[styles.lado, styles.ladoArriba]}>{evolucion.visitante}</Text>
              <Text style={[styles.lado, styles.ladoAbajo]}>{evolucion.local}</Text>
            </View>
          )}
        </View>
      </GestureDetector>
    </View>
  );
}

function momentoLegible(segundo: number, periodos: number): string {
  let periodo = 1;
  while (periodo < periodos && segundo > finDePeriodo(periodo)) periodo += 1;
  return `${nombrePeriodo(periodo)} · ${minutosYSegundos(finDePeriodo(periodo) - segundo)}`;
}

function Fila({
  label,
  izquierda,
  derecha,
  escribir = String,
}: {
  label: string;
  izquierda: number;
  derecha: number;
  escribir?: (n: number) => string;
}) {
  return (
    <View
      style={styles.fila}
      accessible
      accessibilityLabel={`${label}: ${escribir(izquierda)} frente a ${escribir(derecha)}`}
    >
      <Text style={[styles.valor, izquierda > derecha && styles.valorMejor]}>
        {escribir(izquierda)}
      </Text>
      <Text style={styles.filaLabel}>{label}</Text>
      <Text style={[styles.valor, styles.valorDerecha, derecha > izquierda && styles.valorMejor]}>
        {escribir(derecha)}
      </Text>
    </View>
  );
}

const ACCION: Record<TipoCanasta, string> = {
  libre: 'Tiro libre',
  triple: 'Triple',
  mate: 'Mate',
  bandeja: 'Bandeja',
  gancho: 'Gancho',
  palmeo: 'Palmeo',
  tiro: 'Tiro de 2',
};

function describir(canasta: Canasta & { libres?: number }): string {
  if (canasta.libres) return `${canasta.libres} tiros libres`;
  // En una bandeja o un mate la distancia no dice nada
  const conDistancia = canasta.tipo === 'triple' || canasta.tipo === 'tiro';
  const distancia =
    conDistancia && canasta.metros ? ` a ${canasta.metros.toFixed(1).replace('.', ',')} m` : '';
  const pase = canasta.asistente ? ` · pase de ${canasta.asistente}` : '';
  return `${ACCION[canasta.tipo]}${distancia}${pase}`;
}

function Lista({
  titulo,
  nota,
  canastas,
  colores,
  local,
  conPeriodo = false,
}: {
  titulo: string;
  nota?: string;
  canastas: (Canasta & { libres?: number })[];
  colores: Colores;
  local: Team;
  conPeriodo?: boolean;
}) {
  if (!canastas.length) return null;

  return (
    <View style={styles.seccion}>
      <SectionHeader title={titulo} style={nota ? styles.tituloConNota : undefined} />
      {nota && <Text style={styles.nota}>{nota}</Text>}
      <View style={styles.tabla}>
        {canastas.map((c, i) => {
          const deCasa = c.equipo === local.abbreviation;
          return (
            <View key={c.id}>
              {i > 0 && <View style={styles.separador} />}
              <View style={styles.canasta} accessible>
                <View
                  style={[
                    styles.barra,
                    { backgroundColor: deCasa ? colores.local : colores.visitante },
                  ]}
                />
                <View style={styles.reloj}>
                  {conPeriodo && (
                    <Text style={styles.relojPeriodo}>{nombrePeriodo(c.periodo)}</Text>
                  )}
                  <Text style={styles.relojTexto}>{c.reloj}</Text>
                </View>
                <View style={styles.canastaTextos}>
                  <Text style={styles.canastaJugador} numberOfLines={1}>
                    {c.jugador || c.equipo}
                  </Text>
                  <Text style={styles.canastaDetalle} numberOfLines={2}>
                    {describir(c)}
                  </Text>
                </View>
                <Text style={styles.canastaMarcador}>
                  <Text style={!deCasa && styles.canastaAnota}>{c.visitante}</Text>
                  {' – '}
                  <Text style={deCasa && styles.canastaAnota}>{c.local}</Text>
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grafica: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  leyenda: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  leyendaTitulo: { ...type.stat },
  leyendaAyuda: { ...type.caption, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  lienzo: { height: ALTO },
  lado: {
    ...type.caption,
    position: 'absolute',
    left: 0,
    color: colors.textSecondary,
  },
  ladoArriba: { top: 0 },
  ladoAbajo: { bottom: MARGEN_PIE },

  tabla: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    paddingHorizontal: spacing.md,
    marginBottom: spacing.xl,
  },
  separador: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  filaLabel: {
    ...type.caption,
    flex: 1,
    fontFamily: fontFamily.regular,
    textAlign: 'center',
  },
  valor: {
    ...type.stat,
    fontSize: 17,
    width: 68,
    color: colors.textMuted,
  },
  valorDerecha: { textAlign: 'right' },
  valorMejor: { fontFamily: fontFamily.bold, color: colors.text },
  cambios: {
    ...type.caption,
    textAlign: 'center',
    paddingVertical: spacing.md,
  },

  seccion: { marginTop: spacing.xs },
  tituloConNota: { marginBottom: spacing.xs },
  nota: {
    ...type.caption,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
  canasta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 52,
  },
  barra: {
    width: 4,
    alignSelf: 'stretch',
    borderRadius: radius.full,
  },
  reloj: { width: 42 },
  relojPeriodo: { ...type.caption, color: colors.textMuted },
  relojTexto: { ...type.stat, fontSize: 13, color: colors.textSecondary },
  canastaTextos: { flex: 1 },
  canastaJugador: { ...type.teamName },
  canastaDetalle: {
    ...type.caption,
    fontFamily: fontFamily.regular,
  },
  canastaMarcador: { ...type.stat, color: colors.textMuted },
  canastaAnota: { fontFamily: fontFamily.bold, color: colors.text },
});
