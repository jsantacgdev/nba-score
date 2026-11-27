import { useEffect, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from 'expo-router';
import { GameCard } from '@/components/game/GameCard';
import { DateSelector } from '@/components/game/DateSelector';
import { useGamesByDate } from '@/hooks/useGamesByDate';
import { fetchMostRecentGameDate } from '@/lib/api/games';
import { formatLongDate, isSameDay, startOfDay } from '@/lib/format';
import { colors, spacing, type } from '@/constants/theme';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useRecentDays, useUpcomingDays } from '@/hooks/useRecentDays';
import { SearchButton } from '@/components/ui/SearchButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { CollapsibleDaySection } from '@/components/game/CollapsibleDaySection';
import { useGameCounts } from '@/hooks/useGameCounts';
import { useWinProbabilities } from '@/hooks/useWinProbabilities';
import { useGamesConDirecto } from '@/hooks/useLive';

export default function GamesScreen() {
  const [selectedDate, setSelectedDate] = useState<Date>(startOfDay(new Date()));

  const { data: games, isLoading, isRefetching, refetch, error } = useGamesByDate(selectedDate);

  const enPantalla = useIsFocused();
  const safeGames = useGamesConDirecto(games, enPantalla);
  const liveGames = safeGames.filter((g) => g.status === 'live');
  const finalGames = safeGames.filter((g) => g.status === 'final');
  const scheduledGames = safeGames.filter((g) => g.status === 'scheduled');

  const today = startOfDay(new Date());
  const showRecentDays = isSameDay(selectedDate, today) || safeGames.length === 0;

  const { data: recentDays } = useRecentDays(selectedDate, 4);
  const { data: upcomingDays } = useUpcomingDays(selectedDate, 4);
  const { data: gameCounts } = useGameCounts(today, 60, 60);

  const idsPorJugar = [
    ...scheduledGames.map((g) => g.id),
    ...(upcomingDays ?? []).flatMap((d) => d.games.map((g) => g.id)),
  ];
  const { data: probabilidades } = useWinProbabilities(idsPorJugar);

  const hayPartidosHoy = safeGames.length > 0;
  const proximosDias =
    showRecentDays && upcomingDays && upcomingDays.length > 0 ? (
      <View style={styles.recentDaysSection}>
        <SectionHeader title="Próximos partidos" />
        {upcomingDays.map((day) => (
          <CollapsibleDaySection
            key={day.date.toISOString()}
            date={day.date}
            games={day.games}
            probabilidades={probabilidades}
          />
        ))}
      </View>
    ) : null;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.titulo} accessibilityRole="header">
            Partidos
          </Text>
          <Text style={styles.subtitulo}>{formatLongDate(selectedDate)}</Text>
        </View>
        <SearchButton />
      </View>

      <DateSelector
        selectedDate={selectedDate}
        onDateChange={setSelectedDate}
        gameCounts={gameCounts}
      />
      <FlatList
        data={[]}
        renderItem={() => null}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        ListHeaderComponent={
          <View>
            {isLoading && <LoadingState message="Cargando partidos..." compact />}

            {error && (
              <ErrorState
                title="No se pueden cargar los partidos"
                message="Comprueba tu conexión a internet o inténtalo de nuevo en unos segundos."
                onRetry={refetch}
                compact
              />
            )}

            {!isLoading && !error && safeGames.length === 0 && (
              <EmptyState
                icon="basketball-outline"
                title="Sin partidos"
                message="No hay partidos programados para este día."
                compact
              />
            )}

            {!hayPartidosHoy && proximosDias}

            {liveGames.length > 0 && (
              <Section title="En vivo" count={liveGames.length} showLiveIndicator>
                {liveGames.map((g) => (
                  <GameCard key={g.id} game={g} />
                ))}
              </Section>
            )}

            {finalGames.length > 0 && (
              <Section title="Finalizados" count={finalGames.length}>
                {finalGames.map((g) => (
                  <GameCard key={g.id} game={g} />
                ))}
              </Section>
            )}

            {scheduledGames.length > 0 && (
              <Section title="Próximos" count={scheduledGames.length}>
                {scheduledGames.map((g) => (
                  <GameCard key={g.id} game={g} probHome={probabilidades?.[g.id]} />
                ))}
              </Section>
            )}

            {hayPartidosHoy && proximosDias}

            {showRecentDays && recentDays && recentDays.length > 0 && (
              <View style={styles.recentDaysSection}>
                <SectionHeader title="Partidos pasados" accent={colors.textMuted} />
                {recentDays.map((day) => (
                  <CollapsibleDaySection
                    key={day.date.toISOString()}
                    date={day.date}
                    games={day.games}
                  />
                ))}
              </View>
            )}
          </View>
        }
      />
    </SafeAreaView>
  );
}

function Section({
  title,
  count,
  showLiveIndicator,
  children,
}: {
  title: string;
  count: number;
  showLiveIndicator?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <SectionHeader
        title={title}
        count={count}
        accent={showLiveIndicator ? colors.live : colors.primary}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  titulo: {
    ...type.screenTitle,
  },
  subtitulo: {
    ...type.label,
    color: colors.primary,
  },
  listContent: { padding: spacing.lg, paddingTop: spacing.sm },
  section: { marginBottom: spacing.xl },
  recentDaysSection: {
    marginTop: spacing.md,
    marginBottom: spacing.xl,
  },
});
