import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { GameCard } from '@/components/game/GameCard';
import { formatShortDate } from '@/lib/format';
import type { Game } from '@/types/domain';
import { colors, radius, spacing, type } from '@/constants/theme';

type Props = {
  date: Date;
  games: Game[];
  defaultExpanded?: boolean;
  probabilidades?: Record<string, number>;
};

export function CollapsibleDaySection({
  date,
  games,
  defaultExpanded = false,
  probabilidades,
}: Props) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <Animated.View style={styles.container} layout={LinearTransition.duration(250)}>
      <Pressable
        onPress={() => setExpanded(!expanded)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={({ pressed }) => [styles.header, pressed && styles.headerPressed]}
      >
        <Text style={styles.dateLabel}>{formatShortDate(date)}</Text>
        <Text style={styles.gameCount}>
          {games.length} {games.length === 1 ? 'partido' : 'partidos'}
        </Text>
      </Pressable>

      {expanded && (
        <Animated.View
          entering={FadeIn.duration(200)}
          exiting={FadeOut.duration(150)}
          style={styles.gamesList}
        >
          {games.map((g) => (
            <GameCard key={g.id} game={g} probHome={probabilidades?.[g.id]} />
          ))}
        </Animated.View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderCurve: 'continuous',
  },
  headerPressed: {
    backgroundColor: colors.surfaceLight,
  },
  dateLabel: {
    ...type.teamName,
  },
  gameCount: {
    ...type.caption,
    color: colors.textMuted,
  },
  gamesList: {
    marginTop: spacing.sm,
  },
});
