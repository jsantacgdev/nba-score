import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { miles } from '@/lib/rachas';
import { colors, fontFamily, spacing, type } from '@/constants/theme';
import type { LeaderStat } from '@/types/domain';

const ETIQUETA: Record<LeaderStat, string> = {
  points: 'PTS',
  rebounds: 'REB',
  assists: 'AST',
  steals: 'ROB',
  blocks: 'TAP',
  minutes: 'MIN',
  threes: 'T3',
  fieldGoalPct: 'TC%',
  threePointPct: 'T3%',
  freeThrowPct: 'TL%',
  trueShootingPct: 'TR%',
};

function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? '') + (partes[1]?.[0] ?? '')).toUpperCase();
}

type Props = {
  entry: {
    rank: number;
    playerId: string;
    playerName: string;
    photoUrl?: string;
    teamAbbreviation?: string;
    teamLogoUrl?: string;
    gamesPlayed: number;
  };
  stat: LeaderStat;
  /** La cifra por la que se ordena, ya escrita como se muestra. */
  valor: string;
  primero: boolean;
  /** Sin ficha no hay nada que abrir. */
  conFicha?: boolean;
};

/**
 * Una fila de la clasificación. Solo se muestra la cifra por la que se
 * ordena; el resto de medias están a un toque, en la ficha del jugador.
 */
export function LeaderRow({ entry, stat, valor, primero, conFicha = true }: Props) {
  const partidos = `${miles(entry.gamesPlayed)} ${entry.gamesPlayed === 1 ? 'partido' : 'partidos'}`;

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/player/[id]', params: { id: entry.playerId } })}
      disabled={!conFicha}
      accessibilityRole={conFicha ? 'button' : 'text'}
      accessibilityLabel={`${entry.rank}. ${entry.playerName}, ${valor} ${ETIQUETA[stat]}`}
      style={({ pressed }) => [
        styles.fila,
        !primero && styles.filaConLinea,
        pressed && styles.filaPressed,
      ]}
    >
      <Text style={styles.rank}>{entry.rank}</Text>

      <PlayerAvatar photoUrl={entry.photoUrl} initials={iniciales(entry.playerName)} size={40} />

      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {entry.playerName}
        </Text>
        <View style={styles.teamRow}>
          {entry.teamAbbreviation && (
            <TeamLogo logoUrl={entry.teamLogoUrl} abbreviation={entry.teamAbbreviation} size={14} />
          )}
          <Text style={styles.teamText} numberOfLines={1}>
            {[entry.teamAbbreviation, partidos].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>

      <View style={styles.valorCelda}>
        <Text style={styles.valor}>{valor}</Text>
        <Text style={styles.valorEtiqueta}>{ETIQUETA[stat]}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
  },
  filaConLinea: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  filaPressed: { backgroundColor: colors.surface },
  rank: {
    ...type.stat,
    minWidth: 22,
    textAlign: 'center',
    color: colors.textMuted,
  },
  info: { flex: 1 },
  name: {
    ...type.teamName,
    fontSize: 16,
  },
  teamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: 2,
  },
  teamText: {
    ...type.caption,
    color: colors.textMuted,
  },
  valorCelda: { alignItems: 'flex-end', minWidth: 52 },
  valor: {
    ...type.stat,
    fontFamily: fontFamily.bold,
    fontSize: 19,
    lineHeight: 24,
  },
  valorEtiqueta: {
    ...type.label,
    fontSize: 11,
    lineHeight: 14,
    color: colors.textMuted,
  },
});
