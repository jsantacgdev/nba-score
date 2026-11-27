import { Fragment } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { usePlayer, usePlayerCareerTotals } from '@/hooks/usePlayerDetail';
import { getPositionName } from '@/constants/positions';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';
import type { Player } from '@/types/domain';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { usePaddingInferior } from '@/hooks/useBottomInset';

type Fila = { label: string; v1: number; v2: number; decimals?: number; suffix?: string };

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

  const isLoading = l1 || l2 || ls1 || ls2;

  if (!id1 || !id2) {
    return (
      <ErrorState
        icon="alert-circle-outline"
        title="Comparativa no válida"
        message="Faltan los dos jugadores que comparar."
      />
    );
  }

  if (isLoading) {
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

  const trayectoria: Fila[] = s1 && s2
    ? [
        { label: 'Temporadas', v1: s1.seasons, v2: s2.seasons },
        { label: 'Partidos', v1: s1.gamesPlayed, v2: s2.gamesPlayed },
        { label: 'Anillos', v1: s1.championships, v2: s2.championships },
      ]
    : [];
  const porPartido: Fila[] = s1 && s2
    ? [
        { label: 'Minutos', v1: s1.minutes, v2: s2.minutes, decimals: 1 },
        { label: 'Puntos', v1: s1.points, v2: s2.points, decimals: 1 },
        { label: 'Rebotes', v1: s1.rebounds, v2: s2.rebounds, decimals: 1 },
        { label: 'Asistencias', v1: s1.assists, v2: s2.assists, decimals: 1 },
        { label: 'Robos', v1: s1.steals, v2: s2.steals, decimals: 1 },
        { label: 'Tapones', v1: s1.blocks, v2: s2.blocks, decimals: 1 },
      ]
    : [];
  const tiro: Fila[] = s1 && s2
    ? [
        { label: 'Tiros de campo', v1: s1.fieldGoalPct * 100, v2: s2.fieldGoalPct * 100, decimals: 1, suffix: '%' },
        { label: 'Triples', v1: s1.threePointPct * 100, v2: s2.threePointPct * 100, decimals: 1, suffix: '%' },
        { label: 'Tiros libres', v1: s1.freeThrowPct * 100, v2: s2.freeThrowPct * 100, decimals: 1, suffix: '%' },
      ]
    : [];

  return (
    <ScrollView style={styles.container} contentContainerStyle={[styles.content, paddingInferior]}>
      <View style={styles.playersHeader}>
        <PlayerHeader player={p1} />
        <PlayerHeader player={p2} />
      </View>

      {s1 && s2 ? (
        <>
          <Bloque titulo="Trayectoria" filas={trayectoria} />
          <Bloque titulo="Medias por partido" filas={porPartido} />
          <Bloque titulo="Acierto en el tiro" filas={tiro} />
          <Text style={styles.nota}>
            Carreras de {s1.firstSeason} a {s1.lastSeason} y de {s2.firstSeason} a{' '}
            {s2.lastSeason}. Solo cuentan las temporadas cargadas en la base de datos.
          </Text>
        </>
      ) : (
        <EmptyState
          icon="stats-chart-outline"
          title="Sin datos para comparar"
          message="Uno o ambos jugadores no tienen temporadas registradas en el histórico."
          compact
        />
      )}
    </ScrollView>
  );
}

function PlayerHeader({ player }: { player: Player }) {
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
    </View>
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
  const better1 = v1 > v2;
  const better2 = v2 > v1;

  // Barras relativas al mayor de los dos
  const max = Math.max(v1, v2);
  const pct1 = max > 0 ? (v1 / max) * 100 : 0;
  const pct2 = max > 0 ? (v2 / max) * 100 : 0;

  return (
    <View
      style={styles.statRow}
      accessible
      accessibilityLabel={`${label}: ${v1.toFixed(decimals)}${suffix} frente a ${v2.toFixed(decimals)}${suffix}`}
    >
      <View style={styles.statValuesRow}>
        <Text style={[styles.statValue, styles.statValueLeft, better1 && styles.statValueBest]}>
          {v1.toFixed(decimals)}
          {suffix}
        </Text>
        <Text style={styles.statLabel}>{label}</Text>
        <Text style={[styles.statValue, styles.statValueRight, better2 && styles.statValueBest]}>
          {v2.toFixed(decimals)}
          {suffix}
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
