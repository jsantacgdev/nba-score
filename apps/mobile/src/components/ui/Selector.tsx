import type { StyleProp, ViewStyle } from 'react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';

/** Elegir una entre pocas opciones que caben en una fila: "Carrera | Prime". */
export function Selector<T extends string>({
  opciones,
  valor,
  onCambio,
  fondo = colors.surface,
  style,
}: {
  opciones: { valor: T; label: string }[];
  valor: T;
  onCambio: (valor: T) => void;
  /** Dentro de una tarjeta hace falta otro tono para que se distinga. */
  fondo?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.fila, { backgroundColor: fondo }, style]} accessibilityRole="tablist">
      {opciones.map((o) => {
        const activa = o.valor === valor;
        return (
          <Pressable
            key={o.valor}
            onPress={() => onCambio(o.valor)}
            accessibilityRole="tab"
            accessibilityState={{ selected: activa }}
            style={({ pressed }) => [
              styles.opcion,
              activa && styles.activa,
              pressed && !activa && styles.pulsada,
            ]}
          >
            <Text style={[styles.texto, activa && styles.textoActivo]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  fila: {
    flexDirection: 'row',
    borderRadius: radius.md,
    padding: 3,
    gap: 3,
  },
  opcion: {
    flex: 1,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm + 2,
  },
  activa: { backgroundColor: colors.primary },
  pulsada: { opacity: 0.6 },
  texto: {
    ...type.label,
    fontSize: 14,
    fontFamily: fontFamily.semibold,
  },
  textoActivo: { color: colors.background },
});
