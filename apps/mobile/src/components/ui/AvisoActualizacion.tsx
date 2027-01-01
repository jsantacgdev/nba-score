import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { setBackgroundColorAsync } from 'expo-system-ui';
import { reloadAsync } from 'expo-updates';
import { useBuscarActualizacion } from '@/hooks/useBuscarActualizacion';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';

export function AvisoActualizacion({ bottom }: { bottom: number }) {
  const hayVersionNueva = useBuscarActualizacion();
  const [descartado, setDescartado] = useState(false);
  const [aplicando, setAplicando] = useState(false);

  if (!hayVersionNueva || descartado) return null;

  const actualizar = async () => {
    setAplicando(true);
    try {
      await setBackgroundColorAsync(colors.background);
      await reloadAsync({
        reloadScreenOptions: {
          backgroundColor: colors.background,
          spinner: { color: colors.primary },
        },
      });
    } catch {
      setAplicando(false);
    }
  };

  return (
    <Animated.View
      entering={FadeInDown.duration(200)}
      exiting={FadeOut.duration(150)}
      accessibilityLiveRegion="polite"
      style={[styles.aviso, { bottom }]}
    >
      <Text style={styles.texto}>Hay una versión nueva</Text>

      <Pressable
        onPress={() => void actualizar()}
        disabled={aplicando}
        accessibilityRole="button"
        accessibilityState={{ disabled: aplicando, busy: aplicando }}
        hitSlop={{ top: 6, bottom: 6 }}
        style={({ pressed }) => [styles.boton, (pressed || aplicando) && styles.botonPressed]}
      >
        <Text style={styles.botonTexto}>{aplicando ? 'Actualizando…' : 'Actualizar'}</Text>
      </Pressable>

      <Pressable
        onPress={() => setDescartado(true)}
        disabled={aplicando}
        accessibilityRole="button"
        accessibilityLabel="Cerrar aviso"
        style={styles.cerrar}
      >
        <Ionicons name="close" size={20} color={colors.textSecondary} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  aviso: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingLeft: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceLight,
    elevation: 6,
  },
  texto: { ...type.teamName, flex: 1, marginRight: spacing.md },
  boton: {
    justifyContent: 'center',
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
  },
  botonPressed: { backgroundColor: colors.primaryDark },
  botonTexto: {
    ...type.label,
    fontFamily: fontFamily.semibold,
    color: colors.background,
  },
  cerrar: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 48,
    height: 48,
  },
});
