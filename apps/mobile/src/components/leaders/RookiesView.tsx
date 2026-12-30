import { Pressable, RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { Trophy } from '@/components/ui/Trophy';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAwardHistory } from '@/hooks/useAwards';
import { useRookieOdds, useSeasonRookies } from '@/hooks/useRookies';
import { carreraRookies, porcentaje } from '@/lib/rookieRace';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';
import type { LeaderEntry, RookieOdds, RookieRaceOdds } from '@/types/domain';

type Fila = {
  key: string;
  /** Sus medias. Falta en un favorito que aún no ha debutado. */
  rookie?: LeaderEntry;
  odds?: RookieOdds;
  /** Puesto en la carrera por el premio; solo lo tienen los favoritos. */
  puesto?: number;
  ganador?: boolean;
};

type Seccion = { title: string; note?: string; data: Fila[] };

/**
 * La última temporada en la que llegó gente de otra liga: la ABA cerró en
 * 1976. La NBA no da lo que jugaron allí, así que parecen rookies.
 */
const ULTIMA_CON_OTRA_LIGA = '1976-77';

/**
 * Los rookies de la temporada con sus medias y cómo va la carrera por el
 * Rookie del Año. En la temporada en curso, el orden lo marcan las cuotas;
 * en una ya cerrada, encabeza el ganador.
 */
export function RookiesView({ season, esActual }: { season?: string; esActual: boolean }) {
  const rookies = useSeasonRookies(season);
  const cuotas = useRookieOdds(season, esActual);
  const premios = useAwardHistory('roy');

  // Sin cuotas todavía se espera a ellas: ordenar por puntos y reordenar al
  // llegar haría saltar la lista
  if (rookies.isLoading || (esActual && cuotas.isLoading)) {
    return <LoadingState message="Cargando rookies..." compact />;
  }

  if (rookies.error) {
    return (
      <ErrorState
        title="No se pueden cargar los rookies"
        message="Comprueba tu conexión o inténtalo de nuevo en unos segundos."
        onRetry={() => void rookies.refetch()}
        compact
      />
    );
  }

  const lista = rookies.data ?? [];
  if (lista.length === 0) {
    return (
      <EmptyState
        icon="school-outline"
        title="Sin rookies"
        message="No hay datos para saber quién debutó esta temporada."
        compact
      />
    );
  }

  const ganadorId = premios.data?.find((p) => p.season === season)?.playerId;
  const secciones = montarSecciones(
    lista,
    ganadorId,
    esActual ? cuotas.data : null,
    esActual && !!cuotas.error,
  );
  const ultima = secciones.at(-1);
  if (ultima && season && season <= ULTIMA_CON_OTRA_LIGA) {
    ultima.note = 'Puede incluir a quien ya había jugado en otra liga, como la ABA.';
  }

  return (
    <SectionList
      sections={secciones}
      keyExtractor={(f) => f.key}
      stickySectionHeadersEnabled={false}
      contentContainerStyle={styles.list}
      refreshControl={
        <RefreshControl
          refreshing={rookies.isRefetching || cuotas.isRefetching}
          onRefresh={() => {
            void rookies.refetch();
            if (esActual) void cuotas.refetch();
          }}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
      renderSectionHeader={({ section }) => (
        <View style={styles.seccion}>
          <SectionHeader
            title={section.title}
            count={section.data.length}
            style={section.note ? styles.seccionConNota : undefined}
          />
          {section.note && <Text style={styles.nota}>{section.note}</Text>}
        </View>
      )}
      renderItem={({ item, index }) => (
        <RookieRow fila={item} season={season} primero={index === 0} />
      )}
    />
  );
}

function montarSecciones(
  lista: LeaderEntry[],
  ganadorId: string | undefined,
  cuotas: RookieRaceOdds | null | undefined,
  fallaronCuotas: boolean,
): Seccion[] {
  const fila = (r: LeaderEntry): Fila => ({ key: r.playerId, rookie: r });

  const ganador = ganadorId ? lista.find((r) => r.playerId === ganadorId) : undefined;
  if (ganador) {
    return conDatos([
      { title: 'Rookie del Año', data: [{ ...fila(ganador), ganador: true }] },
      { title: 'Resto de rookies', data: lista.filter((r) => r !== ganador).map(fila) },
    ]);
  }

  if (cuotas && cuotas.entries.length > 0) {
    const { favoritos, resto } = carreraRookies(lista, cuotas.entries);
    return conDatos([
      {
        title: 'Carrera al Rookie del Año',
        note: `Opciones de ganarlo según las cuotas de ${cuotas.provider} en ESPN, sin el margen de la casa.`,
        data: favoritos.map((f, i) => ({
          key: f.rookie?.playerId ?? `espn:${f.odds.espnId || f.odds.name}`,
          rookie: f.rookie,
          odds: f.odds,
          puesto: i + 1,
        })),
      },
      { title: 'Resto de rookies', data: resto.map(fila) },
    ]);
  }

  return [
    {
      title: 'Rookies',
      note: fallaronCuotas ? 'No se han podido cargar las cuotas del Rookie del Año.' : undefined,
      data: lista.map(fila),
    },
  ];
}

function conDatos(secciones: Seccion[]): Seccion[] {
  return secciones.filter((s) => s.data.length > 0);
}

function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? '') + (partes[1]?.[0] ?? '')).toUpperCase();
}

const MEDIAS = [
  { campo: 'points', etiqueta: 'PTS', voz: 'puntos' },
  { campo: 'rebounds', etiqueta: 'REB', voz: 'rebotes' },
  { campo: 'assists', etiqueta: 'AST', voz: 'asistencias' },
  { campo: 'steals', etiqueta: 'ROB', voz: 'robos' },
  { campo: 'blocks', etiqueta: 'TAP', voz: 'tapones' },
  { campo: 'minutes', etiqueta: 'MIN', voz: 'minutos' },
] as const;

function RookieRow({ fila, season, primero }: { fila: Fila; season?: string; primero: boolean }) {
  const { rookie, odds } = fila;
  const nombre = rookie?.playerName ?? odds?.name ?? '';
  const partidos = rookie
    ? `${rookie.gamesPlayed} ${rookie.gamesPlayed === 1 ? 'partido' : 'partidos'}`
    : 'Aún no ha debutado';

  const voz = [
    fila.puesto ? `${fila.puesto}.` : '',
    nombre,
    fila.ganador ? 'Rookie del Año' : '',
    odds ? `${porcentaje(odds.probability)} de opciones, cuota ${odds.odds}` : '',
    rookie
      ? MEDIAS.flatMap((m) => {
          const media = rookie[m.campo];
          return media === null ? [] : [`${media.toFixed(1)} ${m.voz}`];
        }).join(', ')
      : 'aún no ha debutado',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      onPress={
        rookie
          ? () => router.push({ pathname: '/player/[id]', params: { id: rookie.playerId } })
          : undefined
      }
      disabled={!rookie}
      accessibilityRole="button"
      accessibilityLabel={voz}
      style={({ pressed }) => [
        styles.fila,
        !primero && styles.filaConLinea,
        pressed && styles.filaPressed,
      ]}
    >
      <View style={styles.cabecera}>
        <Text style={styles.puesto}>{fila.puesto ?? ''}</Text>

        <PlayerAvatar
          photoUrl={rookie?.photoUrl ?? odds?.photoUrl}
          initials={iniciales(nombre)}
          size={40}
        />

        <View style={styles.info}>
          <Text style={styles.nombre} numberOfLines={1}>
            {nombre}
          </Text>
          <View style={styles.equipo}>
            {rookie?.teamAbbreviation && (
              <TeamLogo
                logoUrl={rookie.teamLogoUrl}
                abbreviation={rookie.teamAbbreviation}
                size={14}
              />
            )}
            <Text style={styles.equipoTexto} numberOfLines={1}>
              {[rookie?.teamAbbreviation, partidos].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>

        {odds && (
          <View style={styles.cuotaCelda}>
            <Text style={styles.probabilidad}>{porcentaje(odds.probability)}</Text>
            <Text style={styles.cuota}>{odds.odds}</Text>
          </View>
        )}

        {fila.ganador && season && <Trophy award="roy" season={season} size={36} />}
      </View>

      {rookie && (
        <View style={styles.medias}>
          {MEDIAS.map((m) => (
            <View key={m.campo} style={styles.media}>
              <Text style={styles.mediaValor}>{rookie[m.campo]?.toFixed(1) ?? '—'}</Text>
              <Text style={styles.mediaEtiqueta}>{m.etiqueta}</Text>
            </View>
          ))}
        </View>
      )}
    </Pressable>
  );
}

/** Ancho de la columna del puesto, para que las medias cuadren con la foto. */
const ANCHO_PUESTO = 22;

const styles = StyleSheet.create({
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
  seccion: { paddingTop: spacing.md, backgroundColor: colors.background },
  seccionConNota: { marginBottom: spacing.xs },
  nota: {
    ...type.caption,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
  fila: { paddingVertical: spacing.md },
  filaConLinea: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  // Más claro que el de las medias, que ya van sobre fondo de tarjeta
  filaPressed: { backgroundColor: colors.surfaceLight },
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  puesto: {
    ...type.stat,
    minWidth: ANCHO_PUESTO,
    textAlign: 'center',
    color: colors.textMuted,
  },
  info: { flex: 1 },
  nombre: {
    ...type.teamName,
    fontSize: 16,
  },
  equipo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: 2,
  },
  equipoTexto: {
    ...type.caption,
    color: colors.textMuted,
  },
  cuotaCelda: { alignItems: 'flex-end', minWidth: 52 },
  probabilidad: {
    ...type.stat,
    fontFamily: fontFamily.bold,
    fontSize: 19,
    lineHeight: 24,
    color: colors.primary,
  },
  cuota: {
    ...type.label,
    fontSize: 11,
    lineHeight: 14,
    color: colors.textMuted,
  },
  medias: {
    flexDirection: 'row',
    marginTop: spacing.sm,
    marginLeft: ANCHO_PUESTO + spacing.md,
    paddingVertical: 6,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  media: { flex: 1, alignItems: 'center' },
  mediaValor: {
    ...type.stat,
    fontSize: 14,
    lineHeight: 18,
  },
  mediaEtiqueta: {
    ...type.label,
    fontSize: 10,
    lineHeight: 13,
    color: colors.textMuted,
  },
});
