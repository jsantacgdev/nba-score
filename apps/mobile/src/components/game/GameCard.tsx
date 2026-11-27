import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { NumeroVivo } from '@/components/ui/NumeroVivo';
import type { Game } from '@/types/domain';
import { formatShortDate, formatTime } from '@/lib/format';
import { useRelojVivo } from '@/hooks/useRelojVivo';
import { colors, radius, spacing, type } from '@/constants/theme';
import { teamColor, withAlpha } from '@/constants/teamColors';

type Props = {
  game: Game;
  showDate?: boolean;
  probHome?: number;
};

/**
 * Tarjeta de partido en formato marcador de retransmisión: visitante a la
 * izquierda, local a la derecha y el resultado grande en el centro. Cada
 * lado lleva el color de su equipo.
 */
export function GameCard({ game, showDate = false, probHome }: Props) {
  const isLive = game.status === 'live';
  const isFinal = game.status === 'final';
  const isScheduled = game.status === 'scheduled';
  const reloj = useRelojVivo(game.timeRemaining, game.liveUpdatedAt, isLive);

  const colorVisitante = teamColor(game.awayTeam.abbreviation);
  const colorLocal = teamColor(game.homeTeam.abbreviation);

  const ganaLocal = game.scoreHome > game.scoreAway;
  const ganaVisitante = game.scoreAway > game.scoreHome;
  // En un partido acabado, el perdedor se apaga; en directo, los dos brillan.
  const colorPuntos = (gana: boolean) =>
    isFinal && !gana ? colors.textMuted : colors.text;

  const periodo = textoPeriodo(game.period);
  const estado = isLive
    ? [periodo, reloj].filter(Boolean).join(' · ') || 'En vivo'
    : isFinal
      ? 'Final'
      : formatTime(game.startsAt);

  const etiquetaAccesible = isScheduled
    ? `${game.awayTeam.name} contra ${game.homeTeam.name}, ${estado}`
    : `${game.awayTeam.name} ${game.scoreAway}, ${game.homeTeam.name} ${game.scoreHome}, ${estado}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiquetaAccesible}
      onPress={() => router.push({ pathname: '/game/[id]', params: { id: game.id } })}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundImage: `linear-gradient(90deg, ${withAlpha(colorVisitante, 0.2)} 0%, rgba(0,0,0,0) 42%, rgba(0,0,0,0) 58%, ${withAlpha(colorLocal, 0.2)} 100%)`,
        },
        isLive && styles.cardLive,
        pressed && styles.cardPressed,
      ]}
    >
      <View style={[styles.franja, styles.franjaIzquierda, { backgroundColor: colorVisitante }]} />
      <View style={[styles.franja, styles.franjaDerecha, { backgroundColor: colorLocal }]} />

      <Equipo
        team={game.awayTeam}
        align="left"
        prob={isScheduled && probHome !== undefined ? 1 - probHome : undefined}
      />

      <View style={styles.centro}>
        {showDate && <Text style={styles.fecha}>{formatShortDate(game.startsAt)}</Text>}

        {isScheduled ? (
          <Text style={styles.hora}>{estado}</Text>
        ) : (
          <View style={styles.marcador}>
            <NumeroVivo
              valor={game.scoreAway}
              activo={isLive}
              colorBase={colorPuntos(ganaVisitante)}
              style={[styles.puntos, styles.puntosVisitante]}
            />
            <Text style={styles.guion}>–</Text>
            <NumeroVivo
              valor={game.scoreHome}
              activo={isLive}
              colorBase={colorPuntos(ganaLocal)}
              style={[styles.puntos, styles.puntosLocal]}
            />
          </View>
        )}

        {isLive ? (
          <View style={styles.enVivo}>
            <PuntoPulsante />
            <Text style={styles.enVivoTexto}>{estado}</Text>
          </View>
        ) : isFinal ? (
          <Text style={styles.estado}>{estado}</Text>
        ) : null}
      </View>

      <Equipo
        team={game.homeTeam}
        align="right"
        prob={isScheduled && probHome !== undefined ? probHome : undefined}
      />
    </Pressable>
  );
}

function Equipo({
  team,
  align,
  prob,
}: {
  team: Game['homeTeam'];
  align: 'left' | 'right';
  prob?: number;
}) {
  const alineacion = align === 'left' ? styles.equipoIzquierda : styles.equipoDerecha;
  return (
    <View style={[styles.equipo, alineacion]}>
      <View style={styles.logoFondo}>
        {team.logoUrl ? (
          <Image
            source={{ uri: team.logoUrl }}
            style={styles.logo}
            contentFit="contain"
            transition={150}
          />
        ) : (
          <Text style={styles.logoTexto}>{team.abbreviation}</Text>
        )}
      </View>
      <Text style={[styles.nombre, { textAlign: align }]} numberOfLines={1} adjustsFontSizeToFit>
        {team.name}
      </Text>
      {prob !== undefined && (
        <Text style={[styles.prob, prob >= 0.5 && styles.probFavorito]}>
          {Math.round(prob * 100)}%
        </Text>
      )}
    </View>
  );
}

function PuntoPulsante() {
  const opacidad = useSharedValue(1);

  useEffect(() => {
    opacidad.value = withRepeat(
      withTiming(0.25, { duration: 700, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [opacidad]);

  const animado = useAnimatedStyle(() => ({ opacity: opacidad.value }));
  return <Animated.View style={[styles.punto, animado]} />;
}

/** 1-4 → "Q1".."Q4"; 5 → "PR"; 6 → "PR2"... */
function textoPeriodo(period?: number): string {
  if (!period) return '';
  if (period <= 4) return `Q${period}`;
  const prorroga = period - 4;
  return prorroga === 1 ? 'PR' : `PR${prorroga}`;
}

const FRANJA = 3;

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0)',
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    overflow: 'hidden',
  },
  cardLive: {
    borderColor: withAlpha(colors.live, 0.55),
  },
  cardPressed: {
    backgroundColor: colors.surfaceLight,
  },
  franja: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: FRANJA,
  },
  franjaIzquierda: { left: 0 },
  franjaDerecha: { right: 0 },

  equipo: {
    flex: 1,
    gap: spacing.xs,
  },
  equipoIzquierda: { alignItems: 'flex-start' },
  equipoDerecha: { alignItems: 'flex-end' },
  logoFondo: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 32,
    height: 32,
  },
  logoTexto: {
    ...type.label,
    color: colors.text,
  },
  nombre: {
    ...type.teamName,
    alignSelf: 'stretch',
  },
  prob: {
    ...type.label,
    color: colors.textMuted,
  },
  probFavorito: {
    color: colors.primary,
  },

  centro: {
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    gap: spacing.xs,
  },
  fecha: {
    ...type.label,
    fontSize: 12,
    color: colors.textMuted,
  },
  marcador: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  puntos: {
    ...type.score,
    minWidth: 56,
  },
  puntosVisitante: { textAlign: 'right' },
  puntosLocal: { textAlign: 'left' },
  guion: {
    ...type.score,
    fontSize: 24,
    color: colors.textMuted,
    marginHorizontal: spacing.sm,
  },
  hora: {
    ...type.score,
    fontSize: 30,
    lineHeight: 34,
  },
  estado: {
    ...type.label,
  },
  enVivo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  punto: {
    width: 7,
    height: 7,
    borderRadius: radius.full,
    backgroundColor: colors.live,
  },
  enVivoTexto: {
    ...type.label,
    color: colors.live,
  },
});
