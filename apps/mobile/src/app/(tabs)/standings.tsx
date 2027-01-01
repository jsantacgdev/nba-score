import { useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { Trophy } from '@/components/ui/Trophy';
import { SeasonButton, SeasonPicker } from '@/components/ui/SeasonPicker';
import { useSeasonProjection } from '@/hooks/useSeasonProjection';
import { useStandings, useStandingsSeasons } from '@/hooks/useStandings';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';
import type { LeagueStanding, SeasonProjection } from '@/types/domain';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';

type ConferenceFilter = 'East' | 'West';

type Vista = 'balance' | 'sedes' | 'forma' | 'proyeccion';

const VISTAS: { key: Vista; label: string }[] = [
  { key: 'balance', label: 'Balance' },
  { key: 'sedes', label: 'Casa y fuera' },
  { key: 'forma', label: 'Forma' },
];

const VISTA_PROYECCION: { key: Vista; label: string } = { key: 'proyeccion', label: 'Proyección' };

/** Cortes de la tabla: del 7.º al 10.º van al play-in, del 11.º en adelante fuera. */
function corteAntesDe(posicion: number): string | null {
  if (posicion === 7) return 'Play-in';
  if (posicion === 11) return 'Fuera de playoffs';
  return null;
}

export default function StandingsScreen() {
  const [conference, setConference] = useState<ConferenceFilter>('East');
  const [vistaElegida, setVista] = useState<Vista>('balance');
  const [pickedSeason, setPickedSeason] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const { data: seasons } = useStandingsSeasons();
  const season = pickedSeason ?? seasons?.[0]?.season;
  const seasonInfo = seasons?.find((s) => s.season === season);

  const { data: standings, isLoading, error, refetch, isRefetching } = useStandings(season);

  const { data: proyeccion, refetch: refetchProyeccion } = useSeasonProjection(
    season,
    season === seasons?.[0]?.season,
  );
  const proyecciones = new Map((proyeccion ?? []).map((p) => [p.teamId, p]));
  const vistas = proyecciones.size > 0 ? [...VISTAS, VISTA_PROYECCION] : VISTAS;
  const vista = vistas.some((v) => v.key === vistaElegida) ? vistaElegida : 'balance';

  const deConferencia = (standings ?? []).filter((s) => s.conference === conference);
  const filtered =
    vista === 'proyeccion'
      ? (proyeccion ?? []).flatMap((p) => deConferencia.filter((s) => s.teamId === p.teamId))
      : deConferencia;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          Clasificación
        </Text>
      </View>

      <View style={styles.tabsRow} accessibilityRole="tablist">
        <ConferenceTab
          label="Este"
          active={conference === 'East'}
          onPress={() => setConference('East')}
        />
        <ConferenceTab
          label="Oeste"
          active={conference === 'West'}
          onPress={() => setConference('West')}
        />
      </View>

      <View style={styles.seasonRow}>
        <SeasonButton
          season={season}
          onPress={() => setPickerOpen(true)}
          champion={seasonInfo?.champion}
        />
        <Pressable
          onPress={() => router.push({ pathname: '/playoffs', params: { season: season ?? '' } })}
          accessibilityRole="button"
          style={({ pressed }) => [styles.cuadroBoton, pressed && styles.cuadroBotonPressed]}
        >
          <Text style={styles.cuadroTexto}>Cuadro de playoffs</Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.vistaScroll}
        contentContainerStyle={styles.vistaRow}
      >
        {vistas.map((v) => (
          <Pressable
            key={v.key}
            onPress={() => setVista(v.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: vista === v.key }}
            style={({ pressed }) => [
              styles.vistaChip,
              pressed && vista !== v.key && styles.vistaChipPressed,
              vista === v.key && styles.vistaChipActive,
            ]}
          >
            <Text style={[styles.vistaChipText, vista === v.key && styles.vistaChipTextActive]}>
              {v.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {isLoading && <LoadingState message="Cargando clasificación..." />}

      {error && <ErrorState title="No se puede cargar la clasificación" onRetry={refetch} />}

      {!isLoading && !error && (
        <FlatList
          data={filtered}
          keyExtractor={(s) => s.teamId}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => {
                void refetch();
                void refetchProyeccion();
              }}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          ListHeaderComponent={<StandingsHeaderRow vista={vista} />}
          renderItem={({ item, index }) => (
            <>
              {corteAntesDe(index + 1) && <Corte texto={corteAntesDe(index + 1) ?? ''} />}
              <StandingsRow
                standing={item}
                position={index + 1}
                season={season}
                vista={vista}
                proyeccion={proyecciones.get(item.teamId)}
              />
            </>
          )}
          ListFooterComponent={
            vista === 'proyeccion' ? (
              <Text style={styles.nota}>Estimación que no tiene en cuenta las lesiones.</Text>
            ) : undefined
          }
        />
      )}

      <SeasonPicker
        visible={pickerOpen}
        seasons={seasons ?? []}
        selected={season}
        onSelect={(s) => {
          setPickedSeason(s);
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </SafeAreaView>
  );
}

function ConferenceTab({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [styles.confTab, pressed && !active && styles.confTabPressed]}
    >
      <Text style={[styles.confTabText, active && styles.confTabTextActive]}>{label}</Text>
      <View style={[styles.confTabLinea, active && styles.confTabLineaActiva]} />
    </Pressable>
  );
}

/** Corte rotulado entre zonas de la tabla. */
function Corte({ texto }: { texto: string }) {
  return (
    <View style={styles.corte}>
      <Text style={styles.corteTexto}>{texto}</Text>
      <View style={styles.corteLinea} />
    </View>
  );
}

function StandingsHeaderRow({ vista }: { vista: Vista }) {
  return (
    <View style={styles.headerRow}>
      <Text style={[styles.headerText, styles.colPosition]}>#</Text>
      <Text style={[styles.headerText, styles.colTeam]}>Equipo</Text>

      {vista === 'balance' && (
        <>
          <Text style={[styles.headerText, styles.colStat]}>V</Text>
          <Text style={[styles.headerText, styles.colStat]}>D</Text>
          <Text style={[styles.headerText, styles.colStat]}>%</Text>
          <Text style={[styles.headerText, styles.colStatDiff]}>+/-</Text>
        </>
      )}

      {vista === 'sedes' && (
        <>
          <Text style={[styles.headerText, styles.colSplit]}>Casa</Text>
          <Text style={[styles.headerText, styles.colSplit]}>Fuera</Text>
        </>
      )}

      {vista === 'forma' && (
        <>
          <Text style={[styles.headerText, styles.colStreak]} numberOfLines={1}>
            Racha
          </Text>
          <Text style={[styles.headerText, styles.colChips]}>Últ. 5</Text>
          <Text style={[styles.headerText, styles.colLast10]}>Últ. 10</Text>
        </>
      )}

      {vista === 'proyeccion' && (
        <>
          <Text style={[styles.headerText, styles.colPrevisto]} maxFontSizeMultiplier={1.1}>
            Previsto
          </Text>
          <Text style={[styles.headerText, styles.colProbabilidad]} maxFontSizeMultiplier={1.1}>
            Play-in
          </Text>
          <Text style={[styles.headerText, styles.colProbabilidad]} maxFontSizeMultiplier={1.1}>
            Playoffs
          </Text>
        </>
      )}
    </View>
  );
}

function probabilidadTexto(probabilidad: number): string {
  if (probabilidad <= 0) return '—';
  if (probabilidad < 0.01) return '<1%';
  if (probabilidad >= 1) return '100%';
  if (probabilidad > 0.99) return '>99%';
  return `${Math.round(probabilidad * 100)}%`;
}

function etiquetaFila(
  standing: LeagueStanding,
  position: number,
  proyeccion?: SeasonProjection,
): string {
  if (!proyeccion) {
    return `${position}. ${standing.name}, ${standing.wins} victorias y ${standing.losses} derrotas`;
  }
  return `${position}. ${standing.name}, previsión de ${proyeccion.wins} victorias y ${proyeccion.losses} derrotas, entre ${proyeccion.winsLow} y ${proyeccion.winsHigh} victorias. Play-in ${probabilidadTexto(proyeccion.probPlayIn)}, playoffs ${probabilidadTexto(proyeccion.probPlayoffs)}`;
}

const RACHA_MINIMA = 3;

function rachaTexto(streak: number): string | null {
  if (streak >= RACHA_MINIMA) return `${streak}V`;
  if (streak <= -RACHA_MINIMA) return `${-streak}D`;
  return null;
}

function TiraResultados({ resultados }: { resultados: ('W' | 'L')[] }) {
  if (resultados.length === 0) {
    return <Text style={[styles.statText, styles.colChips]}>—</Text>;
  }

  return (
    <View style={[styles.colChips, styles.tira]}>
      {resultados.map((resultado, i) => (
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
  );
}

function StandingsRow({
  standing,
  position,
  season,
  vista,
  proyeccion,
}: {
  standing: LeagueStanding;
  position: number;
  season?: string;
  vista: Vista;
  proyeccion?: SeasonProjection;
}) {
  const diff = standing.pointDifferential;

  return (
    <Pressable
      onPress={() =>
        router.push({
          pathname: '/team/[id]',
          params: { id: standing.teamId, season: season ?? '' },
        })
      }
      accessibilityRole="button"
      accessibilityLabel={etiquetaFila(
        standing,
        position,
        vista === 'proyeccion' ? proyeccion : undefined,
      )}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <Text style={[styles.positionText, styles.colPosition]}>{position}</Text>

      <View style={[styles.colTeam, styles.teamCell]}>
        <TeamLogo logoUrl={standing.logoUrl} abbreviation={standing.abbreviation} size={26} />
        <View style={styles.teamTextos}>
          <Text style={styles.teamName} numberOfLines={1}>
            {standing.name}
          </Text>
          {vista === 'proyeccion' && proyeccion && (
            <Text style={styles.teamRango} numberOfLines={1}>
              {proyeccion.winsLow}–{proyeccion.winsHigh} victorias
            </Text>
          )}
        </View>
        {standing.wonChampionship && <Trophy award="champion" season={season ?? ''} size={20} />}
      </View>

      {vista === 'balance' && (
        <>
          <Text style={[styles.statText, styles.colStat]}>{standing.wins}</Text>
          <Text style={[styles.statText, styles.colStat]}>{standing.losses}</Text>
          <Text style={[styles.statText, styles.statTenue, styles.colStat]}>
            {standing.winPercentage.toFixed(3).substring(1)}
          </Text>
          <Text
            style={[
              styles.statText,
              styles.colStatDiff,
              diff > 0 && styles.diffPositive,
              diff < 0 && styles.diffNegative,
            ]}
          >
            {diff > 0 ? '+' : ''}
            {diff.toFixed(1)}
          </Text>
        </>
      )}

      {vista === 'sedes' && (
        <>
          <Text style={[styles.statText, styles.colSplit]}>
            {standing.homeWins}-{standing.homeLosses}
          </Text>
          <Text style={[styles.statText, styles.colSplit]}>
            {standing.awayWins}-{standing.awayLosses}
          </Text>
        </>
      )}

      {vista === 'forma' && (
        <>
          <Text
            style={[
              styles.statText,
              styles.colStreak,
              standing.streak > 0 ? styles.diffPositive : styles.diffNegative,
            ]}
          >
            {rachaTexto(standing.streak) ?? ''}
          </Text>
          <TiraResultados resultados={standing.lastResults} />
          <Text style={[styles.statText, styles.colLast10]}>
            {standing.last10Wins}-{standing.last10Losses}
          </Text>
        </>
      )}

      {vista === 'proyeccion' && proyeccion && (
        <>
          <Text style={[styles.statText, styles.colPrevisto]}>
            {proyeccion.wins}-{proyeccion.losses}
          </Text>
          <Text style={[styles.statText, styles.statTenue, styles.colProbabilidad]}>
            {probabilidadTexto(proyeccion.probPlayIn)}
          </Text>
          <Text style={[styles.statText, styles.colProbabilidad]}>
            {probabilidadTexto(proyeccion.probPlayoffs)}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  title: {
    ...type.screenTitle,
  },

  // Este / Oeste
  tabsRow: {
    flexDirection: 'row',
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  confTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingTop: spacing.md,
  },
  confTabPressed: { backgroundColor: colors.surface },
  confTabText: {
    ...type.label,
    fontFamily: fontFamily.semibold,
    fontSize: 15,
    color: colors.textMuted,
  },
  confTabTextActive: { color: colors.text },
  confTabLinea: {
    height: 3,
    alignSelf: 'stretch',
    marginHorizontal: spacing.xl,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    backgroundColor: 'rgba(0,0,0,0)',
  },
  confTabLineaActiva: { backgroundColor: colors.primary },

  seasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  cuadroBoton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  cuadroBotonPressed: { backgroundColor: colors.surface },
  cuadroTexto: {
    ...type.label,
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    color: colors.primary,
  },

  vistaScroll: { flexGrow: 0, flexShrink: 0 },
  vistaRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  vistaChip: {
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  vistaChipPressed: { backgroundColor: colors.surfaceLight },
  vistaChipActive: { backgroundColor: colors.primary },
  vistaChipText: {
    ...type.label,
    fontSize: 14,
  },
  // Texto oscuro sobre ámbar: el blanco no tiene contraste suficiente
  vistaChipTextActive: { color: colors.background, fontFamily: fontFamily.semibold },

  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },

  // Corte entre zonas
  corte: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
  },
  corteTexto: {
    ...type.caption,
    fontSize: 12,
    color: colors.textMuted,
  },
  corteLinea: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderStrong,
  },

  // Tabla
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  headerText: {
    ...type.label,
    fontSize: 12,
    color: colors.textMuted,
  },
  colPosition: {
    width: 28,
    textAlign: 'center',
  },
  colTeam: {
    flex: 1,
  },
  colStat: {
    width: 40,
    textAlign: 'center',
  },
  colStatDiff: {
    width: 52,
    textAlign: 'right',
  },
  colSplit: {
    width: 62,
    textAlign: 'center',
  },
  colStreak: {
    width: 46,
    textAlign: 'center',
  },
  colChips: {
    width: 90,
    textAlign: 'center',
  },
  colLast10: {
    width: 44,
    textAlign: 'center',
  },
  colPrevisto: {
    width: 62,
    textAlign: 'center',
  },
  colProbabilidad: {
    width: 58,
    textAlign: 'center',
  },
  tira: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 2,
  },
  chip: {
    width: 16,
    height: 18,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipGanado: { backgroundColor: colors.successTint },
  chipPerdido: { backgroundColor: colors.dangerTint },
  chipTexto: {
    fontSize: 10,
    fontFamily: fontFamily.semibold,
  },
  chipTextoGanado: { color: colors.success },
  chipTextoPerdido: { color: colors.danger },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowPressed: {
    backgroundColor: colors.surface,
  },
  positionText: {
    ...type.stat,
    fontSize: 14,
    color: colors.textMuted,
  },
  teamCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.xs,
  },
  teamTextos: { flexShrink: 1 },
  teamName: {
    ...type.teamName,
  },
  teamRango: {
    ...type.caption,
    fontSize: 12,
    color: colors.textMuted,
  },
  nota: {
    ...type.caption,
    fontSize: 12,
    color: colors.textMuted,
    paddingTop: spacing.md,
  },
  statText: {
    ...type.stat,
    fontFamily: fontFamily.medium,
    fontSize: 14,
  },
  statTenue: {
    color: colors.textSecondary,
  },
  diffPositive: {
    color: colors.success,
  },
  diffNegative: {
    color: colors.danger,
  },
});
