import type { StyleProp, ViewStyle } from 'react-native';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, type } from '@/constants/theme';

/**
 * Cabecera de sección estilo rótulo de retransmisión: barra de color,
 * título en mayúsculas condensadas y, opcionalmente, un contador a la derecha.
 */
export function SectionHeader({
  title,
  count,
  accent = colors.primary,
  style,
}: {
  title: string;
  count?: number;
  /** Color de la barra: ámbar por defecto, rojo para lo que está en directo. */
  accent?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.fila, style]} accessibilityRole="header">
      <View style={[styles.barra, { backgroundColor: accent }]} />
      <Text style={styles.titulo} numberOfLines={1}>
        {title}
      </Text>
      {count !== undefined && <Text style={styles.cuenta}>{count}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  barra: {
    width: 4,
    height: 16,
    borderRadius: 2,
  },
  titulo: {
    ...type.sectionLabel,
    flex: 1,
  },
  cuenta: {
    ...type.label,
    color: colors.textMuted,
  },
});
