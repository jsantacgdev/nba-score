import { StyleSheet, Text, View } from 'react-native';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';
import type { GameTeamForm, Team, TeamForm } from '@/types/domain';

const RACHA_MINIMA = 3;

type Props = {
  home: Team;
  away: Team;
  data?: GameTeamForm | null;
  isLoading: boolean;
};

function conferencia(team: Team): string {
  return team.conference === 'East' ? 'Este' : 'Oeste';
}

export function ComoLlegan({ home, away, data, isLoading }: Props) {
  if (isLoading || !data) return null;

  return (
    <View style={styles.seccion}>
      <SectionHeader
        title={data.previousSeason ? 'Así acabaron' : 'Cómo llegan'}
        style={styles.cabeceraSeccion}
      />
      <Text style={styles.caption}>Temporada {data.season}</Text>

      <View style={styles.card}>
        {/* Visitante a la izquierda, como en el marcador */}
        <Columna team={away} forma={data.away} donde="fuera" />
        <View style={styles.separador} />
        <Columna team={home} forma={data.home} donde="casa" />
      </View>
    </View>
  );
}

function Columna({
  team,
  forma,
  donde,
}: {
  team: Team;
  forma: TeamForm;
  donde: 'casa' | 'fuera';
}) {
  const split =
    donde === 'casa'
      ? { label: 'En casa', wins: forma.homeWins, losses: forma.homeLosses }
      : { label: 'Fuera', wins: forma.awayWins, losses: forma.awayLosses };

  const racha =
    forma.streak >= RACHA_MINIMA
      ? `${forma.streak} seguidas`
      : forma.streak <= -RACHA_MINIMA
        ? `${-forma.streak} derrotas seguidas`
        : null;

  return (
    <View style={styles.columna}>
      <View style={styles.cabecera}>
        <TeamLogo logoUrl={team.logoUrl} abbreviation={team.abbreviation} size={24} />
        <Text style={styles.abbr}>{team.abbreviation}</Text>
      </View>

      <Text style={styles.balance}>
        {forma.wins}-{forma.losses}
      </Text>

      {forma.conferenceRank !== undefined && (
        <Text style={styles.puesto}>
          {forma.conferenceRank}º {conferencia(team)}
        </Text>
      )}

      {forma.lastResults.length > 0 && (
        <View
          style={styles.tira}
          accessibilityLabel={`Últimos resultados: ${forma.lastResults
            .map((r) => (r === 'W' ? 'victoria' : 'derrota'))
            .join(', ')}`}
        >
          {forma.lastResults.map((resultado, i) => (
            <View
              key={i}
              style={[styles.chip, resultado === 'W' ? styles.chipGanado : styles.chipPerdido]}
            >
              <Text
                style={[
                  styles.chipTexto,
                  resultado === 'W' ? styles.chipTextoGanado : styles.chipTextoPerdido,
                ]}
              >
                {resultado}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* La línea existe aunque no haya racha: así las dos columnas quedan alineadas */}
      <Text style={[styles.racha, forma.streak > 0 ? styles.rachaBuena : styles.rachaMala]}>
        {racha ?? ' '}
      </Text>

      <View style={styles.datos}>
        <Dato label={split.label} valor={`${split.wins}-${split.losses}`} />
        <Dato label="Anota" valor={forma.pointsFor.toFixed(1)} />
        <Dato label="Encaja" valor={forma.pointsAgainst.toFixed(1)} />
      </View>
    </View>
  );
}

function Dato({ label, valor }: { label: string; valor: string }) {
  return (
    <View style={styles.dato}>
      <Text style={styles.datoLabel}>{label}</Text>
      <Text style={styles.datoValor}>{valor}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  seccion: { marginBottom: spacing.xl },
  cabeceraSeccion: { marginBottom: 2 },
  caption: {
    ...type.caption,
    fontSize: 12,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    padding: spacing.lg,
  },
  separador: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginHorizontal: spacing.md,
  },
  columna: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
  },
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  abbr: {
    ...type.teamName,
  },
  balance: {
    ...type.stat,
    fontFamily: fontFamily.bold,
    fontSize: 26,
    lineHeight: 32,
  },
  puesto: {
    ...type.label,
    fontSize: 13,
  },
  tira: {
    flexDirection: 'row',
    gap: 3,
    marginTop: spacing.xs,
  },
  chip: {
    width: 20,
    height: 20,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipGanado: { backgroundColor: colors.successTint },
  chipPerdido: { backgroundColor: colors.dangerTint },
  chipTexto: {
    fontFamily: fontFamily.semibold,
    fontSize: 11,
  },
  chipTextoGanado: { color: colors.success },
  chipTextoPerdido: { color: colors.danger },
  racha: {
    ...type.label,
    fontSize: 12,
    textAlign: 'center',
  },
  rachaBuena: { color: colors.success },
  rachaMala: { color: colors.danger },
  datos: {
    alignSelf: 'stretch',
    marginTop: spacing.sm,
    gap: spacing.xs,
  },
  dato: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  datoLabel: {
    ...type.caption,
    color: colors.textMuted,
  },
  datoValor: {
    ...type.stat,
    fontSize: 14,
  },
});
