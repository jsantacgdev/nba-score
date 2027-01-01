import { useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SeasonButton, SeasonPicker } from '@/components/ui/SeasonPicker';
import { SearchButton } from '@/components/ui/SearchButton';
import { Selector } from '@/components/ui/Selector';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { EmptyState } from '@/components/ui/EmptyState';
import { useLatestStatsSeason, useSeasonLeaders, useStatsSeasons } from '@/hooks/useLeaders';
import { HistoricoView } from '@/components/leaders/HistoricoView';
import { LeaderRow } from '@/components/leaders/LeaderRow';
import { RookiesView } from '@/components/leaders/RookiesView';
import { esPorcentaje, MINIMO_HISTORICO } from '@/lib/minimosDeTiro';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';
import type { LeaderEntry, LeaderStat } from '@/types/domain';

/** Cada estadística ordena la clasificación; "rookies" cambia de vista. */
type Campo = LeaderStat | 'rookies';

const CAMPOS: { stat: Campo; label: string }[] = [
  { stat: 'points', label: 'Puntos' },
  { stat: 'rebounds', label: 'Rebotes' },
  { stat: 'assists', label: 'Asistencias' },
  { stat: 'steals', label: 'Robos' },
  { stat: 'blocks', label: 'Tapones' },
  { stat: 'threes', label: 'Triples' },
  { stat: 'fieldGoalPct', label: '% Tiros de campo' },
  { stat: 'threePointPct', label: '% Triples' },
  { stat: 'freeThrowPct', label: '% Tiros libres' },
  { stat: 'trueShootingPct', label: '% Tiro real' },
  { stat: 'minutes', label: 'Minutos' },
  { stat: 'rookies', label: 'Rookies' },
];

type Periodo = 'temporada' | 'historico';

const PERIODOS: { valor: Periodo; label: string }[] = [
  { valor: 'temporada', label: 'Temporada' },
  { valor: 'historico', label: 'Histórico' },
];

/** Desde cuándo apunta la NBA cada cosa: por eso Wilt no sale en tapones. */
const DESDE: Record<LeaderStat, string> = {
  points: '1946-47',
  rebounds: '1950-51',
  assists: '1946-47',
  steals: '1973-74',
  blocks: '1973-74',
  minutes: '1951-52',
  threes: '1979-80',
  fieldGoalPct: '1946-47',
  threePointPct: '1979-80',
  freeThrowPct: '1946-47',
  trueShootingPct: '1946-47',
};

function alcance(stat: LeaderStat): string {
  return esPorcentaje(stat)
    ? `Liga regular desde ${DESDE[stat]}, con ${MINIMO_HISTORICO[stat]} o más`
    : `Suma de liga regular desde ${DESDE[stat]}`;
}

function cifra(jugador: LeaderEntry, stat: LeaderStat): string {
  const valor = jugador[stat] ?? 0;
  return (esPorcentaje(stat) ? valor * 100 : valor).toFixed(1);
}

export default function LeadersScreen() {
  const [periodo, setPeriodo] = useState<Periodo>('temporada');
  const [campo, setCampo] = useState<Campo>('points');
  const [pickedSeason, setPickedSeason] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const { data: seasons } = useStatsSeasons();
  const { data: ultimaConDatos } = useLatestStatsSeason();
  const season = pickedSeason ?? ultimaConDatos ?? seasons?.[0];

  const historico = periodo === 'historico';
  // Los rookies son de una temporada: en el histórico se pasa a puntos, y al
  // volver siguen elegidos
  const verRookies = campo === 'rookies' && !historico;
  const stat: LeaderStat = campo === 'rookies' ? 'points' : campo;
  const elegido: Campo = verRookies ? 'rookies' : stat;
  const sinContar = !!season && season < DESDE[stat];
  const etiqueta = CAMPOS.find((c) => c.stat === stat)?.label.replace('% ', '') ?? '';
  const {
    data: leaders,
    isLoading,
    isRefetching,
    refetch,
    error,
  } = useSeasonLeaders(season, stat, !verRookies && !historico);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <Text style={styles.title} accessibilityRole="header">
          Líderes
        </Text>
        <SearchButton />
      </View>

      <Selector opciones={PERIODOS} valor={periodo} onCambio={setPeriodo} style={styles.periodo} />

      <View style={styles.seasonRow}>
        {historico ? (
          <Text style={styles.alcance}>{alcance(stat)}</Text>
        ) : (
          <SeasonButton season={season} onPress={() => setPickerOpen(true)} />
        )}
      </View>

      {/* Campo por el que se ordena */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
        contentContainerStyle={styles.chips}
      >
        {CAMPOS.filter((c) => !historico || c.stat !== 'rookies').map((c) => (
          <Pressable
            key={c.stat}
            onPress={() => setCampo(c.stat)}
            accessibilityRole="button"
            accessibilityState={{ selected: elegido === c.stat }}
            style={({ pressed }) => [
              styles.chip,
              pressed && elegido !== c.stat && styles.chipPressed,
              elegido === c.stat && styles.chipActive,
            ]}
          >
            <Text style={[styles.chipText, elegido === c.stat && styles.chipTextActive]}>
              {c.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {!verRookies && stat === 'trueShootingPct' && (
        <Text style={styles.nota}>Tiene en cuenta los triples y los tiros libres.</Text>
      )}

      {historico ? (
        <HistoricoView stat={stat} />
      ) : verRookies ? (
        <RookiesView season={season} esActual={!!season && season === ultimaConDatos} />
      ) : (
        <>
          {isLoading && <LoadingState message="Cargando líderes..." compact />}

          {error && (
            <ErrorState
              title="No se pueden cargar los líderes"
              message="Comprueba tu conexión o inténtalo de nuevo en unos segundos."
              onRetry={refetch}
              compact
            />
          )}

          {!isLoading && !error && (leaders ?? []).length === 0 && (
            <EmptyState
              icon="stats-chart-outline"
              title={sinContar ? 'Todavía no se contaban' : 'Sin datos'}
              message={
                sinContar
                  ? `La NBA empezó a apuntar los ${etiqueta.toLowerCase()} en ${DESDE[stat]}.`
                  : 'No hay medias registradas para esta temporada.'
              }
              compact
            />
          )}

          <FlatList
            data={leaders ?? []}
            keyExtractor={(l) => `${l.playerId}-${l.rank}`}
            contentContainerStyle={styles.list}
            refreshControl={
              <RefreshControl
                refreshing={isRefetching}
                onRefresh={() => void refetch()}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            }
            renderItem={({ item, index }) => (
              <LeaderRow
                entry={item}
                stat={stat}
                valor={cifra(item, stat)}
                primero={index === 0}
              />
            )}
          />
        </>
      )}

      <SeasonPicker
        visible={pickerOpen}
        title="Temporada"
        seasons={(seasons ?? []).map((s) => ({ season: s }))}
        selected={season}
        onSelect={(s) => {
          setPickedSeason(s);
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  title: {
    ...type.screenTitle,
  },
  periodo: { marginHorizontal: spacing.lg, marginTop: spacing.md },
  seasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    // La misma altura con el botón que con el texto, para que nada salte
    minHeight: 60,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  alcance: { ...type.caption, color: colors.textMuted },
  nota: {
    ...type.caption,
    color: colors.textMuted,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  chipsScroll: { flexGrow: 0, flexShrink: 0 },
  chips: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.sm,
    alignItems: 'center',
  },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  chipPressed: { backgroundColor: colors.surfaceLight },
  chipActive: {
    backgroundColor: colors.primary,
  },
  chipText: {
    ...type.label,
    fontSize: 14,
  },
  // Texto oscuro sobre ámbar: el blanco no tiene contraste suficiente
  chipTextActive: { color: colors.background, fontFamily: fontFamily.semibold },

  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
});
