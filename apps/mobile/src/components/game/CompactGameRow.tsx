import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { Trophy } from '@/components/ui/Trophy';
import { PuntoVivo } from '@/components/ui/PuntoVivo';
import { formatDayMonth, formatTime } from '@/lib/format';
import { colors, fontFamily, spacing, type } from '@/constants/theme';
import type { Game } from '@/types/domain';

const ROUNDS: Record<number, string> = {
  1: 'Primera ronda',
  2: 'Semifinales de conferencia',
  3: 'Finales de conferencia',
  4: 'Finales de la NBA',
};

function roundLabel(game: Game): string | null {
  if (game.seasonType === 'playin') return 'Play-in';
  if (game.seasonType !== 'playoffs') return null;
  return game.playoffRound ? (ROUNDS[game.playoffRound] ?? 'Playoffs') : 'Playoffs';
}

/**
 * Un partido visto desde un equipo: "@ MIA · D 113-123". El equipo propio
 * ya se sabe por la pantalla, así que la fila solo nombra al rival.
 */
export function CompactGameRow({ game, equipoId }: { game: Game; equipoId: string }) {
  const isFinal = game.status === 'final';
  const isLive = game.status === 'live';
  const jugado = isFinal || isLive;

  const esLocal = game.homeTeam.id === equipoId;
  const rival = esLocal ? game.awayTeam : game.homeTeam;
  const propios = esLocal ? game.scoreHome : game.scoreAway;
  const ajenos = esLocal ? game.scoreAway : game.scoreHome;
  const gano = propios > ajenos;

  const ronda = roundLabel(game);
  const serie = game.seriesWins;
  const serieTexto = serie
    ? `${esLocal ? serie.home : serie.away}-${esLocal ? serie.away : serie.home}`
    : null;
  const campeon = !!game.titleDecider && isFinal && gano;

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/game/[id]', params: { id: game.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${formatDayMonth(game.startsAt)}, ${esLocal ? 'contra' : 'en casa de'} ${rival.name}${
        jugado ? `, ${propios} a ${ajenos}` : ''
      }`}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <Text style={styles.date}>{formatDayMonth(game.startsAt)}</Text>

      <View style={styles.rivalCelda}>
        {/* Casa o avión: dónde se juega, sin la convención americana de vs/@ */}
        <Ionicons
          name={esLocal ? 'home' : 'airplane'}
          size={20}
          color={colors.textMuted}
          style={styles.donde}
          accessibilityLabel={esLocal ? 'En casa' : 'Fuera'}
        />
        <TeamLogo logoUrl={rival.logoUrl} abbreviation={rival.abbreviation} size={28} />
        <View style={styles.rivalTextos}>
          <Text style={styles.rivalNombre} numberOfLines={1}>
            {rival.name}
          </Text>
          {ronda && (
            <Text style={styles.ronda} numberOfLines={1}>
              {ronda}
              {serieTexto ? ` · ${serieTexto}` : ''}
            </Text>
          )}
        </View>
        {campeon && <Trophy award="champion" season="" size={18} interactive={false} />}
      </View>

      <View style={styles.resultado}>
        {isLive ? (
          <>
            <PuntoVivo size={6} />
            <Text style={styles.marcador}>
              {propios}-{ajenos}
            </Text>
          </>
        ) : isFinal ? (
          <>
            <Text style={[styles.letra, gano ? styles.victoria : styles.derrota]}>
              {gano ? 'V' : 'D'}
            </Text>
            <Text style={styles.marcador}>
              {propios}-{ajenos}
            </Text>
          </>
        ) : (
          <Text style={styles.hora}>{formatTime(game.startsAt)}</Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 56,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowPressed: {
    backgroundColor: colors.surface,
  },
  date: {
    ...type.caption,
    width: 44,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  rivalCelda: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  donde: {
    width: 26,
    textAlign: 'center',
  },
  rivalTextos: { flexShrink: 1 },
  rivalNombre: {
    ...type.teamName,
    fontSize: 16,
  },
  ronda: {
    ...type.caption,
    fontSize: 12,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
  },
  resultado: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    minWidth: 86,
  },
  letra: {
    width: 12,
    fontSize: 13,
    fontFamily: fontFamily.bold,
  },
  victoria: { color: colors.success },
  derrota: { color: colors.danger },
  marcador: {
    ...type.stat,
    fontFamily: fontFamily.regular,
    fontSize: 14,
    color: colors.textSecondary,
  },
  hora: {
    ...type.stat,
    fontSize: 14,
  },
});
