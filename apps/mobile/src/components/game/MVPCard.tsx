import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';
import type { GameBoxScoreEntry } from '@/types/domain';

/** La mejor actuación de un partido o de una noche, a lo grande. */
export function MVPCard({
  mvp,
  color,
  titulo = 'MVP del partido',
  pie,
}: {
  mvp: GameBoxScoreEntry;
  /** Color de su equipo. */
  color: string;
  titulo?: string;
  /** Línea de contexto bajo el nombre. */
  pie?: string;
}) {
  const nombre = `${mvp.firstName} ${mvp.lastName}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${titulo}: ${nombre}, ${mvp.points} puntos, ${mvp.rebounds} rebotes, ${mvp.assists} asistencias`}
      disabled={mvp.sinFicha}
      onPress={() => router.push({ pathname: '/player/[id]', params: { id: mvp.playerId } })}
      style={({ pressed }) => [styles.mvpCard, pressed && styles.mvpCardPressed]}
    >
      <View style={[styles.franja, { backgroundColor: color }]} />
      <PlayerAvatar
        photoUrl={mvp.photoUrl}
        initials={`${mvp.firstName[0] ?? ''}${mvp.lastName[0] ?? ''}`}
        size={68}
      />
      <View style={styles.mvpInfo}>
        <View style={styles.mvpEtiqueta}>
          <Ionicons name="star" size={12} color={colors.primary} />
          <Text style={styles.mvpEtiquetaTexto}>{titulo}</Text>
        </View>
        <Text style={styles.mvpNombre} numberOfLines={1} adjustsFontSizeToFit>
          {nombre}
        </Text>
        {pie && (
          <Text style={styles.mvpPie} numberOfLines={1}>
            {pie}
          </Text>
        )}
        <View style={styles.mvpCifras}>
          <Cifra valor={mvp.points} etiqueta="PTS" />
          <Cifra valor={mvp.rebounds} etiqueta="REB" />
          <Cifra valor={mvp.assists} etiqueta="AST" />
          <Cifra valor={mvp.gameScore.toFixed(1)} etiqueta="VAL" tenue />
        </View>
      </View>
    </Pressable>
  );
}

function Cifra({
  valor,
  etiqueta,
  tenue = false,
}: {
  valor: string | number;
  etiqueta: string;
  tenue?: boolean;
}) {
  return (
    <View style={styles.cifra}>
      <Text style={[styles.cifraValor, tenue && styles.cifraValorTenue]}>{valor}</Text>
      <Text style={styles.cifraEtiqueta}>{etiqueta}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  mvpCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.sm,
    overflow: 'hidden',
  },
  mvpCardPressed: { backgroundColor: colors.surfaceLight },
  mvpInfo: { flex: 1, gap: 2 },
  mvpEtiqueta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  mvpEtiquetaTexto: {
    ...type.label,
    fontSize: 12,
    color: colors.primary,
  },
  mvpNombre: {
    ...type.teamName,
    fontFamily: fontFamily.bold,
    fontSize: 19,
    lineHeight: 24,
  },
  mvpCifras: {
    flexDirection: 'row',
    gap: spacing.lg,
    marginTop: 2,
  },
  cifra: { alignItems: 'flex-start' },
  cifraValor: {
    ...type.stat,
    fontFamily: fontFamily.bold,
    fontSize: 20,
    lineHeight: 24,
  },
  cifraValorTenue: { color: colors.textSecondary },
  cifraEtiqueta: {
    ...type.label,
    fontSize: 11,
    lineHeight: 14,
    color: colors.textMuted,
  },
  mvpPie: { ...type.caption, color: colors.textMuted },
  franja: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 3 },
});
