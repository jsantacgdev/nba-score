import { Fragment, useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';
import { SeasonButton, SeasonPicker } from '@/components/ui/SeasonPicker';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Selector } from '@/components/ui/Selector';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { Trophy } from '@/components/ui/Trophy';
import {
  usePlayer,
  usePlayerAwards,
  usePlayerCareerTotals,
  useTemporadas,
} from '@/hooks/usePlayerDetail';
import { getPositionName } from '@/constants/positions';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';
import { mejorTemporada, temporadasEnComun } from '@/lib/temporadas';
import type { Player, PlayerAward, PlayerCareerTotals, TemporadaJugador } from '@/types/domain';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { usePaddingInferior } from '@/hooks/useBottomInset';

/** En null lo que la NBA no apuntaba entonces: sale un guion. */
type Fila = {
  label: string;
  v1: number | null;
  v2: number | null;
  decimals?: number;
  suffix?: string;
};

type Modo = 'carrera' | 'temporada' | 'prime';

const MODOS: { valor: Modo; label: string }[] = [
  { valor: 'carrera', label: 'Carrera' },
  { valor: 'temporada', label: 'Temporada' },
  { valor: 'prime', label: 'Prime' },
];

/** Lo que tienen igual una temporada y una carrera entera. */
type Medias = Pick<
  TemporadaJugador & PlayerCareerTotals,
  | 'minutes'
  | 'points'
  | 'rebounds'
  | 'assists'
  | 'steals'
  | 'blocks'
  | 'fieldGoalPct'
  | 'threePointPct'
  | 'freeThrowPct'
>;

function filasPorPartido(a: Medias, b: Medias): Fila[] {
  return [
    { label: 'Minutos', v1: a.minutes, v2: b.minutes, decimals: 1 },
    { label: 'Puntos', v1: a.points, v2: b.points, decimals: 1 },
    { label: 'Rebotes', v1: a.rebounds, v2: b.rebounds, decimals: 1 },
    { label: 'Asistencias', v1: a.assists, v2: b.assists, decimals: 1 },
    { label: 'Robos', v1: a.steals, v2: b.steals, decimals: 1 },
    { label: 'Tapones', v1: a.blocks, v2: b.blocks, decimals: 1 },
  ];
}

function filasDeTiro(a: Medias, b: Medias): Fila[] {
  const fila = (label: string, v1: number | null, v2: number | null): Fila => ({
    label,
    v1: v1 === null ? null : v1 * 100,
    v2: v2 === null ? null : v2 * 100,
    decimals: 1,
    suffix: '%',
  });
  return [
    fila('Tiros de campo', a.fieldGoalPct, b.fieldGoalPct),
    fila('Triples', a.threePointPct, b.threePointPct),
    fila('Tiros libres', a.freeThrowPct, b.freeThrowPct),
  ];
}

const hayHuecos = (...filas: Fila[]) => filas.some((f) => f.v1 === null || f.v2 === null);

const NOTA_HUECOS = ' El guion es lo que la NBA aún no apuntaba.';

export default function CompareScreen() {
  const paddingInferior = usePaddingInferior();
  const { ids } = useLocalSearchParams<{ ids: string }>();
  const parts = (ids ?? '').split('-vs-');
  const id1 = parts[0] ?? '';
  const id2 = parts[1] ?? '';

  const { data: p1, isLoading: l1 } = usePlayer(id1);
  const { data: p2, isLoading: l2 } = usePlayer(id2);
  const { data: s1, isLoading: ls1 } = usePlayerCareerTotals(id1);
  const { data: s2, isLoading: ls2 } = usePlayerCareerTotals(id2);
  const { data: t1, isLoading: lt1, isError: et1, refetch: rt1 } = useTemporadas(id1);
  const { data: t2, isLoading: lt2, isError: et2, refetch: rt2 } = useTemporadas(id2);
  const { data: premios1 } = usePlayerAwards(id1);
  const { data: premios2 } = usePlayerAwards(id2);

  const [modo, setModo] = useState<Modo>('carrera');
  const [elegida, setElegida] = useState<string | null>(null);
  // En Prime cada uno lleva la suya: la calculada, salvo que se elija otra
  const [prime1, setPrime1] = useState<string | null>(null);
  const [prime2, setPrime2] = useState<string | null>(null);
  const [selectorAbierto, setSelectorAbierto] = useState(false);

  if (!id1 || !id2) {
    return (
      <ErrorState
        icon="alert-circle-outline"
        title="Comparativa no válida"
        message="Faltan los dos jugadores que comparar."
      />
    );
  }

  if (l1 || l2 || ls1 || ls2) {
    return <LoadingState message="Cargando comparativa..." />;
  }
  if (!p1 || !p2) {
    return (
      <ErrorState
        icon="person-remove-outline"
        title="Jugador no encontrado"
        message="No se pueden cargar los datos de uno de los jugadores."
      />
    );
  }

  const comunes = temporadasEnComun(t1 ?? [], t2 ?? []);
  const temporada = elegida ?? comunes[0];
  const mejor1 = mejorTemporada(t1 ?? []);
  const mejor2 = mejorTemporada(t2 ?? []);

  const de = (lista: TemporadaJugador[] | undefined, season?: string | null) =>
    lista?.find((t) => t.season === season);
  const a = modo === 'temporada' ? de(t1, temporada) : (de(t1, prime1) ?? mejor1);
  const b = modo === 'temporada' ? de(t2, temporada) : (de(t2, prime2) ?? mejor2);

  let contenido: ReactNode;
  if (modo === 'carrera') {
    contenido =
      s1 && s2 ? (
        <>
          <Bloque
            titulo="Trayectoria"
            filas={[
              { label: 'Temporadas', v1: s1.seasons, v2: s2.seasons },
              { label: 'Partidos', v1: s1.gamesPlayed, v2: s2.gamesPlayed },
              { label: 'Anillos', v1: s1.championships, v2: s2.championships },
            ]}
          />
          <Bloque titulo="Medias por partido" filas={filasPorPartido(s1, s2)} />
          <Bloque titulo="Acierto en el tiro" filas={filasDeTiro(s1, s2)} />
          <Text style={styles.nota}>
            Carreras de {s1.firstSeason} a {s1.lastSeason} y de {s2.firstSeason} a {s2.lastSeason}.
            Solo cuentan las temporadas cargadas en la base de datos.
            {hayHuecos(...filasPorPartido(s1, s2), ...filasDeTiro(s1, s2)) && NOTA_HUECOS}
          </Text>
        </>
      ) : (
        <SinTemporadas />
      );
  } else if (lt1 || lt2) {
    contenido = <LoadingState message="Cargando temporadas..." />;
  } else if (et1 || et2) {
    contenido = (
      <ErrorState
        compact
        onRetry={() => {
          rt1();
          rt2();
        }}
      />
    );
  } else if (!t1?.length || !t2?.length) {
    contenido = <SinTemporadas />;
  } else if (!a || !b) {
    contenido = (
      <EmptyState
        icon="calendar-outline"
        title="No coincidieron en la liga"
        message={`${p1.lastName} y ${p2.lastName} no jugaron ninguna temporada a la vez. En Prime puedes comparar la mejor de cada uno.`}
        compact
      />
    );
  } else {
    contenido = (
      <>
        <Bloque
          titulo="Medias por partido"
          filas={[
            { label: 'Partidos', v1: a.gamesPlayed, v2: b.gamesPlayed },
            ...filasPorPartido(a, b),
          ]}
        />
        <Bloque titulo="Acierto en el tiro" filas={filasDeTiro(a, b)} />
        <Text style={styles.nota}>
          {modo === 'temporada'
            ? 'Solo cuenta la liga regular.'
            : 'Prime es la temporada regular en la que más rindió por partido, de las que jugó al menos la mitad. Toca la temporada de cada uno para poner otra.'}
          {hayHuecos(...filasPorPartido(a, b), ...filasDeTiro(a, b)) && NOTA_HUECOS}
        </Text>
      </>
    );
  }

  return (
    <>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, paddingInferior]}
      >
        <Selector opciones={MODOS} valor={modo} onCambio={setModo} style={styles.modos} />

        {modo === 'temporada' && comunes.length > 0 && (
          <View style={styles.temporadaFila}>
            <SeasonButton season={temporada} onPress={() => setSelectorAbierto(true)} />
          </View>
        )}

        <View style={styles.playersHeader}>
          <PlayerHeader player={p1}>
            {modo === 'prime' && (
              <TemporadaPropia temporadas={t1} actual={a} mejor={mejor1} onElegir={setPrime1} />
            )}
            {modo !== 'carrera' && a && <DetalleTemporada temporada={a} premios={premios1} />}
          </PlayerHeader>
          <PlayerHeader player={p2}>
            {modo === 'prime' && (
              <TemporadaPropia temporadas={t2} actual={b} mejor={mejor2} onElegir={setPrime2} />
            )}
            {modo !== 'carrera' && b && <DetalleTemporada temporada={b} premios={premios2} />}
          </PlayerHeader>
        </View>

        {contenido}
      </ScrollView>

      <SeasonPicker
        visible={selectorAbierto}
        seasons={comunes.map((season) => ({ season }))}
        selected={temporada}
        onSelect={(season) => {
          setElegida(season);
          setSelectorAbierto(false);
        }}
        onClose={() => setSelectorAbierto(false)}
      />
    </>
  );
}

function SinTemporadas() {
  return (
    <EmptyState
      icon="stats-chart-outline"
      title="Sin datos para comparar"
      message="Uno o ambos jugadores no tienen temporadas registradas en el histórico."
      compact
    />
  );
}

function PlayerHeader({ player, children }: { player: Player; children?: ReactNode }) {
  const meta = [
    getPositionName(player.position),
    player.jerseyNumber ? `#${player.jerseyNumber}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.playerHeader}>
      <PlayerAvatar
        photoUrl={player.photoUrl}
        initials={`${player.firstName[0] ?? ''}${player.lastName[0] ?? ''}`}
        size={80}
      />
      <Text style={styles.playerName} numberOfLines={2}>
        {player.firstName} {player.lastName}
      </Text>
      <Text style={styles.playerMeta}>{meta}</Text>
      {children}
    </View>
  );
}

/** La temporada con la que compite un jugador en Prime, que se puede cambiar. */
function TemporadaPropia({
  temporadas,
  actual,
  mejor,
  onElegir,
}: {
  temporadas?: TemporadaJugador[];
  actual?: TemporadaJugador | null;
  mejor: TemporadaJugador | null;
  onElegir: (season: string) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  if (!temporadas || !actual) return null;

  return (
    <>
      <Pressable
        onPress={() => setAbierto(true)}
        accessibilityRole="button"
        accessibilityLabel={`Temporada ${actual.season}`}
        accessibilityHint="Cambia la temporada de este jugador"
        style={({ pressed }) => [styles.primeBoton, pressed && styles.primeBotonPulsado]}
      >
        <Text style={styles.primeTexto}>{actual.season}</Text>
        <Ionicons name="chevron-down" size={14} color={colors.textSecondary} />
      </Pressable>

      <SeasonPicker
        visible={abierto}
        seasons={temporadas.map((t) => ({
          season: t.season,
          detalle: `${t.points.toFixed(1)} pts · ${t.gamesPlayed} ${t.gamesPlayed === 1 ? 'partido' : 'partidos'}${
            t.season === mejor?.season ? ' · Prime' : ''
          }`,
        }))}
        selected={actual.season}
        onSelect={(season) => {
          onElegir(season);
          setAbierto(false);
        }}
        onClose={() => setAbierto(false)}
      />
    </>
  );
}

/** Con qué equipo la jugó y qué ganó. */
function DetalleTemporada({
  temporada,
  premios,
}: {
  temporada: TemporadaJugador;
  premios?: PlayerAward[];
}) {
  const suyos = (premios ?? []).filter((p) => p.season === temporada.season);

  return (
    <>
      <View style={styles.equipoFila}>
        {temporada.teamCount > 1 ? (
          <Text style={styles.playerMeta}>{temporada.teamCount} equipos</Text>
        ) : temporada.team ? (
          <>
            <TeamLogo
              logoUrl={temporada.team.logoUrl}
              abbreviation={temporada.team.abbreviation}
              size={20}
            />
            <Text style={styles.playerMeta}>{temporada.team.abbreviation}</Text>
          </>
        ) : null}
      </View>
      {suyos.length > 0 && (
        <View style={styles.premios}>
          {suyos.map((p) => (
            <Trophy key={p.award} award={p.award} season={p.season} size={30} />
          ))}
        </View>
      )}
    </>
  );
}

/** Un grupo de cifras enfrentadas, en un solo bloque con líneas finas. */
function Bloque({ titulo, filas }: { titulo: string; filas: Fila[] }) {
  return (
    <View style={styles.bloqueSeccion}>
      <SectionHeader title={titulo} />
      <View style={styles.bloque}>
        {filas.map((f, i) => (
          <Fragment key={f.label}>
            {i > 0 && <View style={styles.separador} />}
            <StatComparison {...f} />
          </Fragment>
        ))}
      </View>
    </View>
  );
}

function StatComparison({ label, v1, v2, decimals = 0, suffix = '' }: Fila) {
  // Si falta uno de los dos no hay mejor ni peor
  const comparables = v1 !== null && v2 !== null;
  const better1 = comparables && v1 > v2;
  const better2 = comparables && v2 > v1;
  const texto = (v: number | null) => (v === null ? '—' : `${v.toFixed(decimals)}${suffix}`);

  // Barras relativas al mayor de los dos
  const max = Math.max(v1 ?? 0, v2 ?? 0);
  const ancho = (v: number | null) => (comparables && max > 0 ? ((v ?? 0) / max) * 100 : 0);
  const pct1 = ancho(v1);
  const pct2 = ancho(v2);

  return (
    <View
      style={styles.statRow}
      accessible
      accessibilityLabel={`${label}: ${v1 === null ? 'sin dato' : texto(v1)} frente a ${v2 === null ? 'sin dato' : texto(v2)}`}
    >
      <View style={styles.statValuesRow}>
        <Text style={[styles.statValue, styles.statValueLeft, better1 && styles.statValueBest]}>
          {texto(v1)}
        </Text>
        <Text style={styles.statLabel}>{label}</Text>
        <Text style={[styles.statValue, styles.statValueRight, better2 && styles.statValueBest]}>
          {texto(v2)}
        </Text>
      </View>

      <View style={styles.barsRow}>
        <View style={[styles.barWrapper, styles.barWrapperLeft]}>
          <View
            style={[styles.bar, { width: `${pct1}%` }, better1 ? styles.barBest : styles.barNormal]}
          />
        </View>
        <View style={[styles.barWrapper, styles.barWrapperRight]}>
          <View
            style={[styles.bar, { width: `${pct2}%` }, better2 ? styles.barBest : styles.barNormal]}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.sm },

  modos: { marginBottom: spacing.lg },
  temporadaFila: {
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  primeBoton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 36,
    marginTop: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  primeBotonPulsado: { backgroundColor: colors.surfaceLight },
  primeTexto: {
    ...type.stat,
    fontFamily: fontFamily.bold,
  },
  equipoFila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 22,
  },
  premios: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
  },

  // Cabecera con ambos jugadores
  playersHeader: {
    flexDirection: 'row',
    gap: spacing.lg,
    paddingBottom: spacing.xl,
  },
  playerHeader: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
  },
  playerName: {
    ...type.teamName,
    fontFamily: fontFamily.bold,
    fontSize: 17,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  playerMeta: {
    ...type.caption,
    fontFamily: fontFamily.regular,
    textAlign: 'center',
  },

  bloqueSeccion: {
    marginBottom: spacing.xl,
  },
  bloque: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    paddingHorizontal: spacing.lg,
  },
  separador: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  statRow: {
    paddingVertical: spacing.md,
  },
  statValuesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  statValue: {
    ...type.stat,
    fontSize: 17,
    color: colors.textMuted,
    width: 76,
  },
  statValueLeft: { textAlign: 'left' },
  statValueRight: { textAlign: 'right' },
  statValueBest: {
    fontFamily: fontFamily.bold,
    color: colors.text,
  },
  statLabel: {
    ...type.caption,
    flex: 1,
    fontFamily: fontFamily.regular,
    textAlign: 'center',
  },
  barsRow: {
    flexDirection: 'row',
    height: 6,
    gap: spacing.xs,
  },
  barWrapper: {
    flex: 1,
    backgroundColor: colors.surfaceLight,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  // La izquierda crece hacia el centro desde la derecha
  barWrapperLeft: { alignItems: 'flex-end' },
  barWrapperRight: { alignItems: 'flex-start' },
  bar: {
    height: '100%',
    borderRadius: radius.full,
  },
  barBest: {
    backgroundColor: colors.primary,
  },
  barNormal: {
    backgroundColor: colors.borderStrong,
  },

  nota: {
    ...type.caption,
    fontSize: 12,
    lineHeight: 17,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
  },
});
