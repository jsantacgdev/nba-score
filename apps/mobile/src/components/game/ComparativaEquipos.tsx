import { Fragment } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';
import { coloresEnfrentados } from '@/constants/teamColors';
import type { EquiposPartido, LineaEquipo, Team } from '@/types/domain';

type Fila = {
  label: string;
  /** Sin valor cuando no hay dato, por ejemplo un porcentaje sin intentos. */
  valor: (l: LineaEquipo) => number | undefined;
  porcentaje?: boolean;
  /** Pérdidas y faltas: destaca quien tiene menos. */
  menosEsMejor?: boolean;
};

const pct = (dentro: number, intentos: number) =>
  intentos > 0 ? (dentro / intentos) * 100 : undefined;

const BLOQUES: { titulo: string; filas: Fila[] }[] = [
  {
    titulo: 'Anotación',
    filas: [
      { label: 'Puntos', valor: (l) => l.points },
      { label: 'Tiros de campo intentados', valor: (l) => l.fgAttempted },
      { label: 'Tiros de campo anotados', valor: (l) => l.fgMade },
      { label: '% Tiros de campo', valor: (l) => pct(l.fgMade, l.fgAttempted), porcentaje: true },
      { label: 'Tiros de 2 intentados', valor: (l) => l.fgAttempted - l.fg3Attempted },
      { label: 'Tiros de 2 anotados', valor: (l) => l.fgMade - l.fg3Made },
      {
        label: '% Tiros de 2',
        valor: (l) => pct(l.fgMade - l.fg3Made, l.fgAttempted - l.fg3Attempted),
        porcentaje: true,
      },
      { label: 'Tiros de 3 intentados', valor: (l) => l.fg3Attempted },
      { label: 'Tiros de 3 anotados', valor: (l) => l.fg3Made },
      { label: '% Tiros de 3', valor: (l) => pct(l.fg3Made, l.fg3Attempted), porcentaje: true },
      { label: 'Tiros libres intentados', valor: (l) => l.ftAttempted },
      { label: 'Tiros libres anotados', valor: (l) => l.ftMade },
      { label: '% Tiros libres', valor: (l) => pct(l.ftMade, l.ftAttempted), porcentaje: true },
      { label: 'Puntos en la pintura', valor: (l) => l.pointsInPaint },
      { label: 'Puntos al contraataque', valor: (l) => l.fastBreakPoints },
    ],
  },
  {
    titulo: 'Rebotes',
    filas: [
      { label: 'Rebotes totales', valor: (l) => l.reboundsOffensive + l.reboundsDefensive },
      { label: 'Rebotes ofensivos', valor: (l) => l.reboundsOffensive },
      { label: 'Rebotes defensivos', valor: (l) => l.reboundsDefensive },
    ],
  },
  {
    titulo: 'Juego',
    filas: [
      { label: 'Asistencias', valor: (l) => l.assists },
      { label: 'Robos', valor: (l) => l.steals },
      { label: 'Tapones', valor: (l) => l.blocks },
      { label: 'Pérdidas', valor: (l) => l.turnovers, menosEsMejor: true },
      { label: 'Faltas personales', valor: (l) => l.fouls, menosEsMejor: true },
      { label: 'Máxima ventaja', valor: (l) => l.largestLead },
    ],
  },
];

type Props = {
  home: Team;
  away: Team;
  data?: EquiposPartido | null;
  /** Cuarto elegido, o null para el partido entero. */
  cuarto: number | null;
  isLoading: boolean;
  isError: boolean;
};

/**
 * Las estadísticas de los dos equipos enfrentadas, del partido o de un
 * cuarto. Como en el marcador, el visitante va a la izquierda.
 */
export function ComparativaEquipos({ home, away, data, cuarto, isLoading, isError }: Props) {
  if (isLoading) {
    return <LoadingState message="Cargando las estadísticas..." compact />;
  }

  const lineas = cuarto === null ? data?.total : data?.porCuarto[cuarto];
  const visitante = lineas?.[away.abbreviation];
  const local = lineas?.[home.abbreviation];

  if (!visitante || !local) {
    const faltaElCuarto = !!data && cuarto !== null;
    return (
      <EmptyState
        icon="stats-chart-outline"
        title={faltaElCuarto ? 'Sin datos por cuarto' : 'Sin estadísticas de equipo'}
        message={
          faltaElCuarto
            ? 'El relato de jugadas de este partido está incompleto y no se puede repartir por cuartos.'
            : isError
              ? 'No se han podido cargar. Se volverá a intentar en unos segundos.'
              : 'No hay estadísticas de equipo de este partido.'
        }
        compact
      />
    );
  }

  const color = coloresEnfrentados(away.abbreviation, home.abbreviation);

  return (
    <View>
      <View style={styles.equipos}>
        <View style={styles.equipo}>
          <TeamLogo logoUrl={away.logoUrl} abbreviation={away.abbreviation} size={28} />
          <Text style={styles.equipoAbbr}>{away.abbreviation}</Text>
        </View>
        <View style={styles.equipo}>
          <Text style={styles.equipoAbbr}>{home.abbreviation}</Text>
          <TeamLogo logoUrl={home.logoUrl} abbreviation={home.abbreviation} size={28} />
        </View>
      </View>

      {BLOQUES.map((bloque) => {
        // Lo que ninguno de los dos tiene no se pinta, salvo los porcentajes:
        // un cuarto sin tiros libres se lee mejor con su hueco
        const filas = bloque.filas.filter(
          (f) => f.porcentaje || (f.valor(visitante) !== undefined && f.valor(local) !== undefined),
        );
        return (
          <View key={bloque.titulo} style={styles.seccion}>
            <SectionHeader title={bloque.titulo} />
            <View style={styles.bloque}>
              {filas.map((f, i) => (
                <Fragment key={f.label}>
                  {i > 0 && <View style={styles.separador} />}
                  <FilaEquipos
                    fila={f}
                    izquierda={f.valor(visitante)}
                    derecha={f.valor(local)}
                    colores={color}
                  />
                </Fragment>
              ))}
            </View>
          </View>
        );
      })}

      {cuarto !== null && data?.descuadra && (
        <Text style={styles.nota}>
          Los cuartos salen del relato de jugadas de ESPN y el total de su box score. Alguna jugada
          no cuadra entre los dos.
        </Text>
      )}
    </View>
  );
}

function FilaEquipos({
  fila,
  izquierda,
  derecha,
  colores,
}: {
  fila: Fila;
  izquierda?: number;
  derecha?: number;
  colores: { visitante: string; local: string };
}) {
  const escribir = (valor?: number) =>
    valor === undefined ? '–' : fila.porcentaje ? `${valor.toFixed(1)}%` : `${valor}`;

  // Barras relativas al mayor de los dos
  const max = Math.max(izquierda ?? 0, derecha ?? 0);
  const ancho = (valor?: number) => (max > 0 ? ((valor ?? 0) / max) * 100 : 0);

  const ventaja =
    izquierda === undefined || derecha === undefined
      ? 0
      : (izquierda - derecha) * (fila.menosEsMejor ? -1 : 1);

  return (
    <View
      style={styles.fila}
      accessible
      accessibilityLabel={`${fila.label}: ${escribir(izquierda)} frente a ${escribir(derecha)}`}
    >
      <View style={styles.valores}>
        <Text style={[styles.valor, styles.valorIzquierda, ventaja > 0 && styles.valorMejor]}>
          {escribir(izquierda)}
        </Text>
        <Text style={styles.label}>{fila.label}</Text>
        <Text style={[styles.valor, styles.valorDerecha, ventaja < 0 && styles.valorMejor]}>
          {escribir(derecha)}
        </Text>
      </View>

      <View style={styles.barras}>
        <View style={[styles.hueco, styles.huecoIzquierda]}>
          <View
            style={[
              styles.barra,
              { width: `${ancho(izquierda)}%`, backgroundColor: colores.visitante },
            ]}
          />
        </View>
        <View style={[styles.hueco, styles.huecoDerecha]}>
          <View
            style={[styles.barra, { width: `${ancho(derecha)}%`, backgroundColor: colores.local }]}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  equipos: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  equipo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  equipoAbbr: { ...type.teamName },

  seccion: { marginBottom: spacing.xl },
  bloque: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    // Justo para que "Tiros de campo intentados" quepa en 360 dp
    paddingHorizontal: spacing.md,
  },
  separador: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },

  fila: { paddingVertical: spacing.md },
  valores: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  valor: {
    ...type.stat,
    fontSize: 17,
    color: colors.textMuted,
    width: 68,
  },
  valorIzquierda: { textAlign: 'left' },
  valorDerecha: { textAlign: 'right' },
  valorMejor: {
    fontFamily: fontFamily.bold,
    color: colors.text,
  },
  label: {
    ...type.caption,
    flex: 1,
    fontFamily: fontFamily.regular,
    textAlign: 'center',
  },
  barras: {
    flexDirection: 'row',
    height: 6,
    gap: spacing.xs,
  },
  hueco: {
    flex: 1,
    backgroundColor: colors.surfaceLight,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  // La izquierda crece hacia el centro desde la derecha
  huecoIzquierda: { alignItems: 'flex-end' },
  huecoDerecha: { alignItems: 'flex-start' },
  barra: {
    height: '100%',
    borderRadius: radius.full,
  },

  nota: {
    ...type.caption,
    fontSize: 12,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
    marginBottom: spacing.lg,
  },
});
