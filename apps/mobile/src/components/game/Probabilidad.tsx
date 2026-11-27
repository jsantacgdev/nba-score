import { StyleSheet, Text, View } from 'react-native';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';
import { coloresEnfrentados } from '@/constants/teamColors';
import type { ModelRecord, Team, WinProbability } from '@/types/domain';

type Props = {
  home: Team;
  away: Team;
  data?: WinProbability | null;
  record?: ModelRecord | null;
  isLoading: boolean;
};

function porcentaje(valor: number): string {
  return `${Math.round(valor * 100)}%`;
}

function conSigno(valor: number, decimales = 1): string {
  const redondeado = Number(valor.toFixed(decimales));
  if (redondeado === 0) return '0';
  return `${redondeado > 0 ? '+' : ''}${redondeado.toFixed(decimales)}`;
}

function dias(n: number): string {
  if (n === 0) return 'sin descanso';
  return `${n} ${n === 1 ? 'día' : 'días'}`;
}

const MEDIDOS_MINIMO = 10;

export function Probabilidad({ home, away, data, record, isLoading }: Props) {
  if (isLoading) return null;

  if (!data) return null;

  const probLocal = data.probHome;
  const probVisitante = 1 - probLocal;
  const favorito = probLocal >= 0.5 ? home : away;
  const color = coloresEnfrentados(away.abbreviation, home.abbreviation);
  const sinJugar = data.gamesHome === 0 && data.gamesAway === 0;
  const pretemporada = data.seasonType === 'preseason';
  const acierto =
    record && record.resolved >= MEDIDOS_MINIMO
      ? `Esta temporada lleva ${record.hits} de ${record.resolved} (${Math.round(
          record.accuracy * 100,
        )}%). Es una estimación, no una apuesta.`
      : 'Acierta el 66% de los partidos de las tres últimas temporadas y el 68% entre 2006 y 2016. Es una estimación, no una apuesta.';
  const caption = pretemporada
    ? 'Pretemporada: el nivel sale de la temporada pasada y los titulares jugarán poco'
    : sinJugar
      ? 'La temporada no ha empezado: el nivel sale de la anterior'
      : `Temporada ${data.season}, con ${data.gamesAway} y ${data.gamesHome} partidos jugados`;

  // Los factores vienen del lado del local: positivo le favorece, negativo
  // favorece al visitante. Cada signo se pinta con el color de su equipo.
  const colorFactor = (valor: number) => {
    const redondeado = Number(valor.toFixed(1));
    return redondeado > 0 ? color.local : redondeado < 0 ? color.visitante : undefined;
  };

  return (
    <View style={styles.seccion}>
      <SectionHeader title="Probabilidad de victoria" style={styles.cabeceraSeccion} />
      <Text style={styles.caption}>{caption}</Text>

      <View style={styles.card}>
        {/* Visitante a la izquierda, como en el marcador */}
        <View style={styles.cabecera}>
          <View style={styles.lado}>
            <TeamLogo logoUrl={away.logoUrl} abbreviation={away.abbreviation} size={28} />
            <Text style={styles.abbr}>{away.abbreviation}</Text>
          </View>
          <View style={[styles.lado, styles.ladoDerecha]}>
            <Text style={styles.abbr}>{home.abbreviation}</Text>
            <TeamLogo logoUrl={home.logoUrl} abbreviation={home.abbreviation} size={28} />
          </View>
        </View>

        <View style={styles.porcentajes}>
          <Text style={[styles.porcentaje, probLocal < 0.5 && styles.porcentajeFavorito]}>
            {porcentaje(probVisitante)}
          </Text>
          <Text style={[styles.porcentaje, probLocal >= 0.5 && styles.porcentajeFavorito]}>
            {porcentaje(probLocal)}
          </Text>
        </View>

        <View style={styles.barra}>
          <View
            style={[
              styles.barraTramo,
              { flex: Math.round(probVisitante * 1000), backgroundColor: color.visitante },
            ]}
          />
          <View
            style={[
              styles.barraTramo,
              { flex: Math.round(probLocal * 1000), backgroundColor: color.local },
            ]}
          />
        </View>

        <View style={styles.factores}>
          <Factor
            label="Nivel de equipo"
            detalle={`${conSigno(data.ratingAway)} vs ${conSigno(data.ratingHome)}`}
            valor={data.ratingHome - data.ratingAway}
            color={colorFactor(data.ratingHome - data.ratingAway)}
          />
          <Factor
            label="Ventaja de campo"
            valor={data.homeAdvantage}
            color={colorFactor(data.homeAdvantage)}
          />
          {!sinJugar && (
            <Factor
              label="Descanso"
              detalle={`${dias(data.restDaysAway)} vs ${dias(data.restDaysHome)}`}
              valor={data.restEffect}
              color={colorFactor(data.restEffect)}
            />
          )}
          <Factor
            label="Bajas"
            detalle={`${data.injuriesAway} vs ${data.injuriesHome}`}
            valor={data.injuryAdjustment}
            color={colorFactor(data.injuryAdjustment)}
          />

          <View style={styles.separador} />

          <Factor
            label="Margen esperado"
            detalle={favorito.abbreviation}
            valor={data.expectedMargin}
            color={colorFactor(data.expectedMargin)}
            destacado
          />
        </View>
      </View>

      <Text style={styles.nota}>{acierto}</Text>
    </View>
  );
}

function Factor({
  label,
  detalle,
  valor,
  color,
  destacado = false,
}: {
  label: string;
  detalle?: string;
  valor: number;
  color?: string;
  destacado?: boolean;
}) {
  return (
    <View style={styles.factor}>
      <Text style={[styles.factorLabel, destacado && styles.factorLabelDestacado]}>{label}</Text>
      {detalle ? <Text style={styles.factorDetalle}>{detalle}</Text> : null}
      <Text
        style={[
          styles.factorValor,
          destacado && styles.factorValorDestacado,
          color ? { color } : null,
        ]}
      >
        {conSigno(valor)}
      </Text>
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
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    padding: spacing.lg,
  },
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  lado: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  ladoDerecha: { justifyContent: 'flex-end' },
  abbr: {
    ...type.teamName,
  },
  porcentajes: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  porcentaje: {
    ...type.stat,
    fontFamily: fontFamily.bold,
    fontSize: 28,
    lineHeight: 34,
    color: colors.textMuted,
  },
  porcentajeFavorito: { color: colors.text },
  barra: {
    flexDirection: 'row',
    height: 10,
    gap: 3,
    marginTop: spacing.sm,
  },
  barraTramo: {
    borderRadius: radius.full,
  },
  factores: {
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  factor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  factorLabel: {
    ...type.caption,
    fontFamily: fontFamily.regular,
    fontSize: 14,
  },
  factorLabelDestacado: {
    fontFamily: fontFamily.semibold,
    color: colors.text,
  },
  factorDetalle: {
    flex: 1,
    ...type.caption,
    fontSize: 12,
    color: colors.textMuted,
  },
  factorValor: {
    ...type.stat,
    marginLeft: 'auto',
    color: colors.textMuted,
    minWidth: 46,
    textAlign: 'right',
  },
  factorValorDestacado: { fontFamily: fontFamily.bold, fontSize: 17 },
  separador: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginVertical: spacing.xs,
  },
  nota: {
    ...type.caption,
    fontSize: 12,
    lineHeight: 16,
    color: colors.textMuted,
    marginTop: spacing.sm,
  },
});
