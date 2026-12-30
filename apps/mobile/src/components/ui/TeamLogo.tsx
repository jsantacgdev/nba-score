import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, fontFamily, radius } from '@/constants/theme';

type Props = {
  logoUrl?: string;
  abbreviation: string;
  size?: number;
};

/** Por debajo no caben las siglas, y al lado ya van escritas. */
const CABEN_LAS_SIGLAS = 28;

export function TeamLogo({ logoUrl, abbreviation, size = 48 }: Props) {
  if (!logoUrl) {
    return (
      <View style={[styles.placeholder, { width: size, height: size, borderRadius: radius.full }]}>
        {size >= CABEN_LAS_SIGLAS && <Text style={styles.placeholderText}>{abbreviation}</Text>}
      </View>
    );
  }

  return (
    <Image
      source={{ uri: logoUrl }}
      style={{ width: size, height: size }}
      contentFit="contain"
      transition={200}
    />
  );
}

const styles = StyleSheet.create({
  placeholder: {
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderText: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontFamily: fontFamily.bold,
  },
});
