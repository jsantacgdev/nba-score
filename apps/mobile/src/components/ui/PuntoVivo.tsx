import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { colors, radius } from '@/constants/theme';

/** Punto rojo que late: indica que un partido está en juego. */
export function PuntoVivo({ size = 7 }: { size?: number }) {
  const opacidad = useSharedValue(1);

  useEffect(() => {
    opacidad.value = withRepeat(
      withTiming(0.25, { duration: 700, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [opacidad]);

  const animado = useAnimatedStyle(() => ({ opacity: opacidad.value }));
  return <Animated.View style={[styles.punto, { width: size, height: size }, animado]} />;
}

const styles = StyleSheet.create({
  punto: {
    borderRadius: radius.full,
    backgroundColor: colors.live,
  },
});
