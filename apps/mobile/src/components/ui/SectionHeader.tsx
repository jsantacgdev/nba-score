import type { StyleProp, ViewStyle } from 'react-native';
import { StyleSheet, Text, View } from 'react-native';
import { PuntoVivo } from '@/components/ui/PuntoVivo';
import { colors, spacing, type } from '@/constants/theme';

/**
 * Cabecera de sección: título y, si hace falta, un contador discreto.
 * Lo que está en directo lleva el punto rojo delante.
 */
export function SectionHeader({
  title,
  count,
  live = false,
  style,
}: {
  title: string;
  count?: number;
  live?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.fila, style]} accessibilityRole="header">
      {live && <PuntoVivo size={8} />}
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
  titulo: {
    ...type.sectionLabel,
    flex: 1,
  },
  cuenta: {
    ...type.label,
    color: colors.textMuted,
  },
});
