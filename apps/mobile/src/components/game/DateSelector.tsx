import { type ComponentRef, useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  addDays,
  claveDia,
  formatDayMonth,
  getWeekdayLabel,
  isSameDay,
  startOfDay,
} from '@/lib/format';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';

type Props = {
  selectedDate: Date;
  onDateChange: (date: Date) => void;
  daysBack?: number;
  daysForward?: number;
  gameCounts?: Map<string, number>;
};

const DAY_ITEM_WIDTH = 64;
const DAY_ITEM_GAP = 8;

const toDateKey = claveDia;

export function DateSelector({
  selectedDate,
  onDateChange,
  daysBack = 60,
  daysForward = 60,
  gameCounts,
}: Props) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const today = startOfDay(new Date());

  const days: Date[] = [];
  for (let i = -daysBack; i <= daysForward; i++) {
    days.push(addDays(today, i));
  }

  useEffect(() => {
    const selectedIndex = days.findIndex((d) => isSameDay(d, selectedDate));
    if (selectedIndex >= 0 && scrollRef.current) {
      const offset = selectedIndex * (DAY_ITEM_WIDTH + DAY_ITEM_GAP) - 120;
      scrollRef.current.scrollTo({ x: Math.max(0, offset), animated: true });
    }
  }, [selectedDate]);

  const goToPreviousDay = () => onDateChange(addDays(selectedDate, -1));
  const goToNextDay = () => onDateChange(addDays(selectedDate, 1));

  return (
    <View style={styles.container}>
      <Pressable
        onPress={goToPreviousDay}
        accessibilityRole="button"
        accessibilityLabel="Día anterior"
        style={({ pressed }) => [styles.arrowButton, pressed && styles.arrowPressed]}
      >
        <Ionicons name="chevron-back" size={22} color={colors.textSecondary} />
      </Pressable>

      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.daysList}
      >
        {days.map((day) => {
          const isSelected = isSameDay(day, selectedDate);
          const isToday = isSameDay(day, today);
          const count = gameCounts?.get(toDateKey(day)) ?? 0;

          const partidos = `${count} ${count === 1 ? 'partido' : 'partidos'}`;

          return (
            <Pressable
              key={day.toISOString()}
              onPress={() => onDateChange(day)}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${getWeekdayLabel(day)} ${formatDayMonth(day)}, ${partidos}`}
              style={({ pressed }) => [
                styles.dayItem,
                count === 0 && !isSelected && styles.dayItemEmpty,
                pressed && !isSelected && styles.dayItemPressed,
                isSelected && styles.dayItemSelected,
              ]}
            >
              <Text style={[styles.dayWeekday, isSelected && styles.dayTextSelected]}>
                {getWeekdayLabel(day)}
              </Text>
              <Text style={[styles.dayNumber, isSelected && styles.dayTextSelected]}>
                {formatDayMonth(day)}
              </Text>
              <Text style={[styles.dayCount, isSelected && styles.dayTextSelected]}>
                {partidos}
              </Text>
              {isToday && !isSelected && <View style={styles.todayMark} />}
            </Pressable>
          );
        })}
      </ScrollView>

      <Pressable
        onPress={goToNextDay}
        accessibilityRole="button"
        accessibilityLabel="Día siguiente"
        style={({ pressed }) => [styles.arrowButton, pressed && styles.arrowPressed]}
      >
        <Ionicons name="chevron-forward" size={22} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  arrowButton: {
    width: 36,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  arrowPressed: {
    backgroundColor: colors.surface,
  },
  daysList: {
    gap: DAY_ITEM_GAP,
    paddingHorizontal: spacing.xs,
  },
  dayItem: {
    width: DAY_ITEM_WIDTH,
    height: 64,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  dayItemEmpty: {
    opacity: 0.45,
  },
  dayItemPressed: {
    backgroundColor: colors.surfaceLight,
  },
  dayItemSelected: {
    backgroundColor: colors.primary,
  },
  dayWeekday: {
    ...type.label,
    fontSize: 12,
    lineHeight: 14,
    color: colors.textMuted,
  },
  dayNumber: {
    fontFamily: fontFamily.condensedHeavy,
    fontSize: 21,
    lineHeight: 24,
    color: colors.text,
  },
  dayCount: {
    ...type.label,
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0.5,
    color: colors.textMuted,
  },
  // Texto oscuro sobre ámbar: el blanco no tiene contraste suficiente.
  dayTextSelected: {
    color: colors.background,
  },
  todayMark: {
    position: 'absolute',
    bottom: 0,
    left: spacing.md,
    right: spacing.md,
    height: 3,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    backgroundColor: colors.primary,
  },
});
