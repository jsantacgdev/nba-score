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
import { router } from 'expo-router';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { SeasonButton, SeasonPicker } from '@/components/ui/SeasonPicker';
import { SearchButton } from '@/components/ui/SearchButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { EmptyState } from '@/components/ui/EmptyState';
import { useStandingsSeasons } from '@/hooks/useStandings';
import { useLatestStatsSeason, useSeasonLeaders } from '@/hooks/useLeaders';
import { RookiesView } from '@/components/leaders/RookiesView';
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
  { stat: 'minutes', label: 'Minutos' },
  { stat: 'rookies', label: 'Rookies' },
];

export default function LeadersScreen() {
  const [campo, setCampo] = useState<Campo>('points');
  const [pickedSeason, setPickedSeason] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const { data: seasons } = useStandingsSeasons();
  const { data: ultimaConDatos } = useLatestStatsSeason();
  const season = pickedSeason ?? ultimaConDatos ?? seasons?.[0]?.season;

  const verRookies = campo === 'rookies';
  const stat: LeaderStat = verRookies ? 'points' : campo;
  const {
    data: leaders,
    isLoading,
    isRefetching,
    refetch,
    error,
  } = useSeasonLeaders(season, stat, !verRookies);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <Text style={styles.title} accessibilityRole="header">
          Líderes
        </Text>
        <SearchButton />
      </View>

      <View style={styles.seasonRow}>
        <SeasonButton season={season} onPress={() => setPickerOpen(true)} />
      </View>

      {/* Campo por el que se ordena */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
        contentContainerStyle={styles.chips}
      >
        {CAMPOS.map((c) => (
          <Pressable
            key={c.stat}
            onPress={() => setCampo(c.stat)}
            accessibilityRole="button"
            accessibilityState={{ selected: campo === c.stat }}
            style={({ pressed }) => [
              styles.chip,
              pressed && campo !== c.stat && styles.chipPressed,
              campo === c.stat && styles.chipActive,
            ]}
          >
            <Text style={[styles.chipText, campo === c.stat && styles.chipTextActive]}>
              {c.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {verRookies ? (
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
              title="Sin datos"
              message="No hay medias registradas para esta temporada."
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
              <LeaderRow entry={item} destacado={stat} primero={index === 0} />
            )}
          />
        </>
      )}

      <SeasonPicker
        visible={pickerOpen}
        title="Temporada"
        seasons={(seasons ?? []).map((s) => ({ season: s.season }))}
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

function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? '') + (partes[1]?.[0] ?? '')).toUpperCase();
}

const ETIQUETA: Record<LeaderStat, string> = {
  points: 'PTS',
  rebounds: 'REB',
  assists: 'AST',
  steals: 'ROB',
  blocks: 'TAP',
  minutes: 'MIN',
};

/**
 * Una fila de la clasificación. Solo se muestra la cifra por la que se
 * ordena; el resto de medias están a un toque, en la ficha del jugador.
 */
function LeaderRow({
  entry,
  destacado,
  primero,
}: {
  entry: LeaderEntry;
  destacado: LeaderStat;
  primero: boolean;
}) {
  const valor = entry[destacado];
  const partidos = `${entry.gamesPlayed} ${entry.gamesPlayed === 1 ? 'partido' : 'partidos'}`;

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/player/[id]', params: { id: entry.playerId } })}
      accessibilityRole="button"
      accessibilityLabel={`${entry.rank}. ${entry.playerName}, ${valor.toFixed(1)} ${ETIQUETA[destacado]}`}
      style={({ pressed }) => [styles.fila, !primero && styles.filaConLinea, pressed && styles.filaPressed]}
    >
      <Text style={styles.rank}>{entry.rank}</Text>

      <PlayerAvatar photoUrl={entry.photoUrl} initials={iniciales(entry.playerName)} size={40} />

      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {entry.playerName}
        </Text>
        <View style={styles.teamRow}>
          {entry.teamAbbreviation && (
            <TeamLogo logoUrl={entry.teamLogoUrl} abbreviation={entry.teamAbbreviation} size={14} />
          )}
          <Text style={styles.teamText} numberOfLines={1}>
            {[entry.teamAbbreviation, partidos].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>

      <View style={styles.valorCelda}>
        <Text style={styles.valor}>{valor.toFixed(1)}</Text>
        <Text style={styles.valorEtiqueta}>{ETIQUETA[destacado]}</Text>
      </View>
    </Pressable>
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
  seasonRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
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
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
  },
  filaConLinea: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  filaPressed: { backgroundColor: colors.surface },
  rank: {
    ...type.stat,
    minWidth: 22,
    textAlign: 'center',
    color: colors.textMuted,
  },
  info: { flex: 1 },
  name: {
    ...type.teamName,
    fontSize: 16,
  },
  teamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: 2,
  },
  teamText: {
    ...type.caption,
    color: colors.textMuted,
  },
  valorCelda: { alignItems: 'flex-end', minWidth: 52 },
  valor: {
    ...type.stat,
    fontFamily: fontFamily.bold,
    fontSize: 19,
    lineHeight: 24,
  },
  valorEtiqueta: {
    ...type.label,
    fontSize: 11,
    lineHeight: 14,
    color: colors.textMuted,
  },
});
