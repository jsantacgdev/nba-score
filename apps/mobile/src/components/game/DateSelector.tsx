import { type ComponentRef, useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import {
  addDays,
  claveDia,
  formatDayMonth,
  getWeekdayLabel,
  isSameDay,
  startOfDay,
} from '@/lib/format';
import { colors, radius, spacing, type } from '@/constants/theme';

type Props = {
  selectedDate: Date;
  onDateChange: (date: Date) => void;
  daysBack?: number;
  daysForward?: number;
  gameCounts?: Map<string, number>;
};

const DAY_ITEM_WIDTH = 58;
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

  const anchoVisible = useRef(0);
  const yaCentrado = useRef(false);

  /** Desplazamiento que deja ese día en el centro de la tira. */
  const offsetDe = (fecha: Date): number | null => {
    const indice = days.findIndex((d) => isSameDay(d, fecha));
    if (indice < 0) return null;
    const ancho = anchoVisible.current || 300;
    const offset =
      spacing.lg + indice * (DAY_ITEM_WIDTH + DAY_ITEM_GAP) - (ancho - DAY_ITEM_WIDTH) / 2;
    return Math.max(0, offset);
  };

  useEffect(() => {
    // El primer centrado lo hace onContentSizeChange, cuando la tira ya mide
    if (!yaCentrado.current) return;
    const offset = offsetDe(selectedDate);
    if (offset !== null) scrollRef.current?.scrollTo({ x: offset, animated: true });
  }, [selectedDate]);

  /** "JUE" → "Jue": el selector no grita. */
  const diaSemana = (d: Date) => {
    const t = getWeekdayLabel(d);
    return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
  };

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.container}
      contentContainerStyle={styles.daysList}
      onLayout={(e) => {
        anchoVisible.current = e.nativeEvent.layout.width;
      }}
      // Al montar, la tira avisa de su tamaño varias veces mientras se
      // colocan los días. Si se desplaza antes de que mida lo suficiente,
      // Android recorta el desplazamiento y la tira se queda semanas atrás.
      onContentSizeChange={(anchoContenido) => {
        if (yaCentrado.current) return;
        const offset = offsetDe(selectedDate);
        if (offset === null) return;
        if (anchoContenido < offset + anchoVisible.current) return;
        yaCentrado.current = true;
        scrollRef.current?.scrollTo({ x: offset, animated: false });
      }}
    >
      {days.map((day) => {
        const isSelected = isSameDay(day, selectedDate);
        const isToday = isSameDay(day, today);
        const count = gameCounts?.get(toDateKey(day)) ?? 0;

        return (
          <Pressable
            key={day.toISOString()}
            onPress={() => onDateChange(day)}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            accessibilityLabel={`${isToday ? 'Hoy, ' : ''}${getWeekdayLabel(day)} ${formatDayMonth(day)}, ${count} ${count === 1 ? 'partido' : 'partidos'}`}
            style={({ pressed }) => [
              styles.dayItem,
              pressed && !isSelected && styles.dayItemPressed,
              isSelected && styles.dayItemSelected,
            ]}
          >
            {/* Seleccionado: fondo ámbar. Hoy: texto ámbar. Nada más. */}
            <Text
              style={[
                styles.dayWeekday,
                isToday && styles.dayTextToday,
                isSelected && styles.dayTextSelected,
              ]}
            >
              {isToday ? 'Hoy' : diaSemana(day)}
            </Text>
            <Text
              style={[
                styles.dayNumber,
                isToday && styles.dayTextToday,
                isSelected && styles.dayTextSelected,
              ]}
            >
              {formatDayMonth(day)}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // El margen va en el contenido y no en la tira: en pantallas de 360dp
  // Android medía la tira sin el margen de abajo y cortaba las fechas.
  container: {
    flexGrow: 0,
    flexShrink: 0,
  },
  daysList: {
    gap: DAY_ITEM_GAP,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  dayItem: {
    width: DAY_ITEM_WIDTH,
    height: 54,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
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
    lineHeight: 15,
    color: colors.textMuted,
  },
  dayNumber: {
    ...type.stat,
    fontSize: 15,
  },
  dayTextToday: {
    color: colors.primary,
  },
  // Texto oscuro sobre ámbar: el blanco no tiene contraste suficiente.
  dayTextSelected: {
    color: colors.background,
  },
});
