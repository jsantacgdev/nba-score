import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { formatDateDMY } from '@/lib/format';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';
import { coloresEnfrentados } from '@/constants/teamColors';
import type { HeadToHead as Historial, HeadToHeadGame, Team } from '@/types/domain';

const PASO = 10;

type Props = {
  /** Local y visitante del partido que se está viendo, no de cada precedente. */
  home: Team;
  away: Team;
  data?: Historial;
  isLoading: boolean;
};

function etiquetaFase(seasonType: string): string | null {
  if (seasonType === 'playoffs') return 'Playoffs';
  if (seasonType === 'playin') return 'Play-in';
  return null;
}

/**
 * Historial entre los dos equipos. Como en el marcador, el visitante del
 * partido actual va siempre a la izquierda y el local a la derecha.
 */
export function HeadToHead({ home, away, data, isLoading }: Props) {
  const [mostrados, setMostrados] = useState(PASO);

  if (isLoading) {
    return <LoadingState message="Cargando el historial..." compact />;
  }

  if (!data || data.games.length === 0) {
    return (
      <EmptyState
        icon="git-compare-outline"
        title="Sin precedentes"
        message="No consta ningún enfrentamiento anterior entre estos equipos."
        compact
      />
    );
  }

  const historial = data;
  const total = historial.games.length;
  const visibles = historial.games.slice(0, mostrados);
  const color = coloresEnfrentados(away.abbreviation, home.abbreviation);

  const grupos: { season: string; games: HeadToHeadGame[] }[] = [];
  for (const game of visibles) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.season === game.season) ultimo.games.push(game);
    else grupos.push({ season: game.season, games: [game] });
  }

  /** Balance de la temporada, visitante primero: "2-1". */
  function balanceDe(season: string): string {
    const delAno = historial.games.filter((g) => g.season === season);
    const visitante = delAno.filter((g) => g.winnerTeamId === away.id).length;
    return `${visitante}-${delAno.length - visitante}`;
  }

  const ganaVisitante = historial.away.wins > historial.home.wins;
  const ganaLocal = historial.home.wins > historial.away.wins;

  return (
    <View style={styles.container}>
      <View style={styles.balanceCard}>
        <View style={styles.balanceRow}>
          <View style={styles.balanceTeam}>
            <TeamLogo logoUrl={away.logoUrl} abbreviation={away.abbreviation} size={36} />
            <Text style={styles.balanceAbbr}>{away.abbreviation}</Text>
          </View>

          <View
            style={styles.balanceMarcador}
            accessibilityLabel={`${away.name} ${historial.away.wins} victorias, ${home.name} ${historial.home.wins}`}
          >
            <Text style={[styles.balanceWins, ganaVisitante && styles.balanceWinsMejor]}>
              {historial.away.wins}
            </Text>
            <Text style={styles.balanceSeparador}>–</Text>
            <Text style={[styles.balanceWins, ganaLocal && styles.balanceWinsMejor]}>
              {historial.home.wins}
            </Text>
          </View>

          <View style={[styles.balanceTeam, styles.balanceTeamDerecha]}>
            <Text style={styles.balanceAbbr}>{home.abbreviation}</Text>
            <TeamLogo logoUrl={home.logoUrl} abbreviation={home.abbreviation} size={36} />
          </View>
        </View>

        <View style={styles.barraBalance}>
          <View
            style={[
              styles.barraTramo,
              { flex: historial.away.wins, backgroundColor: color.visitante },
            ]}
          />
          <View
            style={[styles.barraTramo, { flex: historial.home.wins, backgroundColor: color.local }]}
          />
        </View>

        <Text style={styles.balanceCaption}>
          {total} {total === 1 ? 'enfrentamiento' : 'enfrentamientos'}
          {historial.firstSeason ? ` desde ${historial.firstSeason}` : ''}
        </Text>

        <Racha streak={historial.streak} home={home} away={away} />
      </View>

      <Comparativa
        label="Victorias en casa"
        izquierda={historial.away.winsAtHome}
        derecha={historial.home.winsAtHome}
        colores={color}
      />
      <Comparativa
        label="Puntos por partido"
        izquierda={historial.away.pointsAvg}
        derecha={historial.home.pointsAvg}
        colores={color}
        decimales={1}
      />
      <Comparativa
        label="Mayor victoria"
        izquierda={historial.away.biggestWin?.margin ?? 0}
        derecha={historial.home.biggestWin?.margin ?? 0}
        colores={color}
        prefijo="+"
      />

      <SectionHeader title="Enfrentamientos anteriores" style={styles.listaTitulo} />

      {grupos.map((grupo) => (
        <View key={grupo.season}>
          <View style={styles.temporadaFila}>
            <Text style={styles.temporada}>{grupo.season}</Text>
            <Text style={styles.temporadaBalance}>{balanceDe(grupo.season)}</Text>
          </View>

          {grupo.games.map((game) => (
            <FilaEnfrentamiento key={game.id} game={game} home={home} away={away} />
          ))}
        </View>
      ))}

      {mostrados < total && (
        <Pressable
          onPress={() => setMostrados((n) => n + PASO)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.verMas, pressed && styles.verMasPressed]}
        >
          <Text style={styles.verMasTexto}>Ver más</Text>
        </Pressable>
      )}
    </View>
  );
}

function Racha({
  streak,
  home,
  away,
}: {
  streak?: Historial['streak'];
  home: Team;
  away: Team;
}) {
  if (!streak) return null;

  const equipo = streak.teamId === home.id ? home : away;
  const texto =
    streak.wins === 1
      ? `${equipo.name} ganó el último`
      : `${equipo.name} gana los ${streak.wins} últimos`;

  return (
    <View style={styles.racha}>
      <Ionicons name="flame" size={13} color={colors.primary} />
      <Text style={styles.rachaTexto}>{texto}</Text>
    </View>
  );
}

function Comparativa({
  label,
  izquierda,
  derecha,
  colores,
  decimales = 0,
  prefijo = '',
}: {
  label: string;
  izquierda: number;
  derecha: number;
  colores: { visitante: string; local: string };
  decimales?: number;
  prefijo?: string;
}) {
  const max = Math.max(izquierda, derecha);
  const pctIzquierda = max > 0 ? (izquierda / max) * 100 : 0;
  const pctDerecha = max > 0 ? (derecha / max) * 100 : 0;

  const escribir = (valor: number) =>
    valor > 0 ? `${prefijo}${valor.toFixed(decimales)}` : valor.toFixed(decimales);

  return (
    <View style={styles.comparativa}>
      <View style={styles.comparativaFila}>
        <Text
          style={[
            styles.comparativaValor,
            styles.comparativaValorIzquierda,
            izquierda > derecha && styles.comparativaValorMejor,
          ]}
        >
          {escribir(izquierda)}
        </Text>
        <Text style={styles.comparativaLabel}>{label}</Text>
        <Text
          style={[
            styles.comparativaValor,
            styles.comparativaValorDerecha,
            derecha > izquierda && styles.comparativaValorMejor,
          ]}
        >
          {escribir(derecha)}
        </Text>
      </View>

      <View style={styles.barrasFila}>
        <View style={styles.barraHuecoIzquierda}>
          <View
            style={[
              styles.barra,
              { width: `${pctIzquierda}%`, backgroundColor: colores.visitante },
            ]}
          />
        </View>
        <View style={styles.barraHuecoDerecha}>
          <View
            style={[styles.barra, { width: `${pctDerecha}%`, backgroundColor: colores.local }]}
          />
        </View>
      </View>
    </View>
  );
}

function FilaEnfrentamiento({
  game,
  home,
  away,
}: {
  game: HeadToHeadGame;
  home: Team;
  away: Team;
}) {
  // Izquierda: el visitante del partido actual, jugara donde jugara entonces
  const izquierdaEnCasa = game.homeTeamId === away.id;
  const puntosIzquierda = izquierdaEnCasa ? game.scoreHome : game.scoreAway;
  const puntosDerecha = izquierdaEnCasa ? game.scoreAway : game.scoreHome;
  const ganoIzquierda = game.winnerTeamId === away.id;
  const fase = etiquetaFase(game.seasonType);

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/game/[id]', params: { id: game.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${formatDateDMY(game.startsAt)}: ${away.abbreviation} ${puntosIzquierda}, ${home.abbreviation} ${puntosDerecha}`}
      style={({ pressed }) => [styles.fila, pressed && styles.filaPressed]}
    >
      <View style={styles.filaCabecera}>
        <Text style={styles.filaFecha}>{formatDateDMY(game.startsAt)}</Text>
        {fase && <Text style={styles.filaFase}>{fase}</Text>}
      </View>

      <View style={styles.filaMarcador}>
        <View style={styles.filaEquipo}>
          <TeamLogo logoUrl={away.logoUrl} abbreviation={away.abbreviation} size={22} />
          <Text style={[styles.filaAbbr, ganoIzquierda && styles.filaGanador]}>
            {away.abbreviation}
          </Text>
          {izquierdaEnCasa && <Ionicons name="home" size={11} color={colors.textMuted} />}
        </View>

        <View style={styles.filaPuntos}>
          <Text
            style={[
              styles.filaPuntosTexto,
              styles.filaPuntosIzquierda,
              ganoIzquierda && styles.filaGanador,
            ]}
          >
            {puntosIzquierda}
          </Text>
          <Text style={styles.filaGuion}>–</Text>
          <Text
            style={[
              styles.filaPuntosTexto,
              styles.filaPuntosDerecha,
              !ganoIzquierda && styles.filaGanador,
            ]}
          >
            {puntosDerecha}
          </Text>
        </View>

        <View style={[styles.filaEquipo, styles.filaEquipoDerecha]}>
          {!izquierdaEnCasa && <Ionicons name="home" size={11} color={colors.textMuted} />}
          <Text style={[styles.filaAbbr, !ganoIzquierda && styles.filaGanador]}>
            {home.abbreviation}
          </Text>
          <TeamLogo logoUrl={home.logoUrl} abbreviation={home.abbreviation} size={22} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: spacing.lg },

  balanceCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    padding: spacing.lg,
    marginBottom: spacing.sm,
  },
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  balanceTeam: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  balanceTeamDerecha: {
    justifyContent: 'flex-end',
  },
  balanceAbbr: {
    ...type.teamName,
  },
  balanceMarcador: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  balanceWins: {
    ...type.stat,
    fontFamily: fontFamily.bold,
    fontSize: 28,
    lineHeight: 34,
    color: colors.textMuted,
    minWidth: 40,
    textAlign: 'center',
  },
  balanceWinsMejor: { color: colors.text },
  balanceSeparador: {
    ...type.stat,
    fontSize: 20,
    color: colors.textMuted,
  },
  barraBalance: {
    flexDirection: 'row',
    height: 8,
    gap: 3,
    marginTop: spacing.md,
  },
  barraTramo: {
    borderRadius: radius.full,
  },
  balanceCaption: {
    ...type.caption,
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  racha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: spacing.xs,
  },
  rachaTexto: {
    ...type.label,
    fontSize: 13,
    color: colors.primary,
  },

  comparativa: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  comparativaFila: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  comparativaValor: {
    ...type.stat,
    fontSize: 17,
    color: colors.textMuted,
    width: 60,
  },
  comparativaValorIzquierda: { textAlign: 'left' },
  comparativaValorDerecha: { textAlign: 'right' },
  comparativaValorMejor: { color: colors.text },
  comparativaLabel: {
    ...type.label,
    flex: 1,
    fontSize: 13,
    textAlign: 'center',
  },
  barrasFila: {
    flexDirection: 'row',
    height: 6,
    gap: spacing.xs,
  },
  barraHuecoIzquierda: {
    flex: 1,
    backgroundColor: colors.surfaceLight,
    borderRadius: radius.full,
    overflow: 'hidden',
    alignItems: 'flex-end',
  },
  barraHuecoDerecha: {
    flex: 1,
    backgroundColor: colors.surfaceLight,
    borderRadius: radius.full,
    overflow: 'hidden',
    alignItems: 'flex-start',
  },
  barra: {
    height: '100%',
    borderRadius: radius.full,
  },

  listaTitulo: {
    marginTop: spacing.xl,
    marginBottom: spacing.xs,
  },
  temporadaFila: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
  },
  temporada: {
    ...type.label,
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    color: colors.text,
  },
  temporadaBalance: {
    ...type.label,
    color: colors.textMuted,
  },
  fila: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  filaPressed: { backgroundColor: colors.surface },
  filaCabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  filaFecha: {
    ...type.caption,
    fontSize: 12,
    color: colors.textMuted,
  },
  filaFase: {
    ...type.label,
    fontSize: 12,
    color: colors.primary,
  },
  filaMarcador: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  filaEquipo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  filaEquipoDerecha: {
    justifyContent: 'flex-end',
  },
  filaAbbr: {
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    color: colors.textMuted,
  },
  filaPuntos: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  filaPuntosTexto: {
    fontFamily: fontFamily.condensedBold,
    fontSize: 20,
    fontVariant: ['tabular-nums'],
    color: colors.textMuted,
    minWidth: 40,
  },
  // El guion queda fijo aunque un marcador tenga dos cifras y el otro tres
  filaPuntosIzquierda: { textAlign: 'right' },
  filaPuntosDerecha: { textAlign: 'left' },
  filaGuion: {
    fontFamily: fontFamily.condensedBold,
    fontSize: 16,
    color: colors.textMuted,
  },
  filaGanador: {
    color: colors.text,
  },
  verMas: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: 48,
    marginTop: spacing.sm,
    borderRadius: radius.md,
  },
  verMasPressed: { backgroundColor: colors.surface },
  verMasTexto: {
    ...type.label,
    fontFamily: fontFamily.semibold,
    fontSize: 15,
    color: colors.primary,
  },
});
