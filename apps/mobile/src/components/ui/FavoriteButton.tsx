import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useIsFavorite, useToggleFavorite } from '@/hooks/useFavorites';
import type { TipoFavorito } from '@/lib/favorites';
import { colors, spacing } from '@/constants/theme';
import * as Haptics from 'expo-haptics';

export function FavoriteTeamButton({ teamId, size }: { teamId: string; size?: number }) {
  return <FavoriteButton tipo="teams" id={teamId} size={size} />;
}

export function FavoritePlayerButton({ playerId, size }: { playerId: string; size?: number }) {
  return <FavoriteButton tipo="players" id={playerId} size={size} />;
}

function FavoriteButton({
  tipo,
  id,
  size = 24,
}: {
  tipo: TipoFavorito;
  id: string;
  size?: number;
}) {
  const isFavorite = useIsFavorite(tipo, id);
  const toggle = useToggleFavorite(tipo);
  const scale = useSharedValue(1);
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    scale.value = withSequence(
      withTiming(1.25, { duration: 120 }),
      withSpring(1, { damping: 15, stiffness: 250 }),
    );
  }, [isFavorite, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePress = (e: any) => {
    e.stopPropagation?.();
    Haptics.impactAsync(
      isFavorite ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium,
    );
    toggle.mutate({ id, isFavorite });
  };

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={isFavorite ? 'Quitar de favoritos' : 'Añadir a favoritos'}
      accessibilityState={{ selected: isFavorite }}
      hitSlop={8}
      style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
    >
      <Animated.View style={animatedStyle}>
        <Ionicons
          name={isFavorite ? 'star' : 'star-outline'}
          size={size}
          color={isFavorite ? colors.primary : colors.textSecondary}
        />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    padding: spacing.xs,
  },
  buttonPressed: {
    opacity: 0.6,
  },
});
