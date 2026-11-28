import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { Trophy } from '@/components/ui/Trophy';
import { PuntoVivo } from '@/components/ui/PuntoVivo';
import { formatDayMonth, formatTime, getWeekdayLabel } from '@/lib/format';
import { colors, fontFamily, spacing, type } from '@/constants/theme';
import type { Game } from '@/types/domain';

/**
 * Nombre corto de la ronda. Bajo el rival caben unos 20 caracteres en un
 * móvil de 360 dp, y la serie (" · 3-2") tiene que verse entera:
 * "Semifinales de conferencia" se cortaba antes de llegar a ella.
 */
function roundLabel(game: Game, conferencia?: 'East' | 'West'): string | null {
  if (game.seasonType === 'playin') return 'Play-in';
  if (game.seasonType !== 'playoffs') return null;
  switch (game.playoffRound) {
    case 1:
      return 'Primera ronda';
    case 2:
      return 'Semifinales';
    case 3:
      return conferencia === 'West'
        ? 'Final del Oeste'
        : conferencia === 'East'
          ? 'Final del Este'
          : 'Final de conf.';
    case 4:
      return 'Finales';
    default:
      return 'Playoffs';
  }
}

/**
 * Un partido visto desde un equipo: "@ MIA · D 113-123". El equipo propio
 * ya se sabe por la pantalla, así que la fila solo nombra al rival.
 * conferencia es la del equipo: da nombre a su final de conferencia.
 */
export function CompactGameRow({
  game,
  equipoId,
  conferencia,
}: {
  game: Game;
  equipoId: string;
  conferencia?: 'East' | 'West';
}) {
  const isFinal = game.status === 'final';
  const isLive = game.status === 'live';
  const jugado = isFinal || isLive;

  const esLocal = game.homeTeam.id === equipoId;
  const rival = esLocal ? game.awayTeam : game.homeTeam;
  const propios = esLocal ? game.scoreHome : game.scoreAway;
  const ajenos = esLocal ? game.scoreAway : game.scoreHome;
  const gano = propios > ajenos;

  const ronda = roundLabel(game, conferencia);
  const serie = game.seriesWins;
  const serieTexto = serie
    ? `${esLocal ? serie.home : serie.away}-${esLocal ? serie.away : serie.home}`
    : null;
  const campeon = !!game.titleDecider && isFinal && gano;

  // "SÁB" → "Sáb", como en la tira de días de Partidos
  const semana = getWeekdayLabel(game.startsAt);
  const diaSemana = semana.charAt(0) + semana.slice(1).toLowerCase();

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/game/[id]', params: { id: game.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${diaSemana} ${formatDayMonth(game.startsAt)}, ${esLocal ? 'contra' : 'en casa de'} ${rival.name}${
        jugado ? `, ${propios} a ${ajenos}` : ''
      }`}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={styles.fecha}>
        <Text style={styles.fechaDia} numberOfLines={1}>
          {formatDayMonth(game.startsAt)}
        </Text>
        <Text style={styles.fechaSemana}>{diaSemana}</Text>
      </View>

      <View style={styles.rivalCelda}>
        {/* Casa o avión: dónde se juega, sin la convención americana de vs/@ */}
        <Ionicons
          name={esLocal ? 'home' : 'airplane'}
          size={16}
          color={colors.textMuted}
          style={styles.donde}
          accessibilityLabel={esLocal ? 'En casa' : 'Fuera'}
        />
        <TeamLogo logoUrl={rival.logoUrl} abbreviation={rival.abbreviation} size={24} />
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
            {/* El punto ocupa el hueco de la V/D, pegado al marcador */}
            <View style={styles.puntoHueco}>
              <PuntoVivo size={6} />
            </View>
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
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowPressed: {
    backgroundColor: colors.surface,
  },
  // Fecha y día de la semana en bloque, a la izquierda: "29/11" sobre "Sáb"
  fecha: { width: 44 },
  fechaDia: {
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    lineHeight: 18,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  fechaSemana: {
    fontFamily: fontFamily.regular,
    fontSize: 12,
    lineHeight: 16,
    color: colors.textMuted,
  },
  rivalCelda: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  donde: {
    width: 16,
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
    minWidth: 82,
  },
  letra: {
    width: 12,
    fontSize: 13,
    fontFamily: fontFamily.bold,
  },
  puntoHueco: { width: 12, alignItems: 'flex-start' },
  victoria: { color: colors.success },
  derrota: { color: colors.danger },
  // Ancho fijo a la derecha: la V y la D quedan en columna aunque un
  // marcador tenga dos cifras ("119-95")
  marcador: {
    ...type.stat,
    minWidth: 64,
    textAlign: 'right',
    fontFamily: fontFamily.regular,
    fontSize: 14,
    color: colors.textSecondary,
  },
  hora: {
    ...type.stat,
    fontSize: 14,
  },
});
