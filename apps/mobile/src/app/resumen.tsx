import { Fragment, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ActuacionRow, resultadoDe } from '@/components/game/ActuacionRow';
import { GameCard } from '@/components/game/GameCard';
import { MVPCard } from '@/components/game/MVPCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { usePaddingInferior } from '@/hooks/useBottomInset';
import { useFavoritePlayerIds } from '@/hooks/useFavorites';
import { useNochesVecinas, useResumenNoche, useUltimaNoche } from '@/hooks/useNoche';
import { formatNoche } from '@/lib/format';
import { comoSeDecidio, diaDeNoche, esTripleDoble } from '@/lib/noche';
import { teamColor } from '@/constants/teamColors';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';
import type { Actuacion, Game } from '@/types/domain';

/** Sin contar al mejor de la noche, que va aparte. */
const MEJORES = 5;

/** Lo que pasó mientras aquí se dormía: los partidos de una noche, contados. */
export default function ResumenScreen() {
  const paddingInferior = usePaddingInferior();
  const { noche: pedida } = useLocalSearchParams<{ noche?: string }>();
  const [elegida, setElegida] = useState(pedida || null);

  const ultima = useUltimaNoche(!elegida);
  const noche = elegida ?? ultima.data;
  const { data, isLoading, isPlaceholderData, isRefetching, error, refetch } =
    useResumenNoche(noche);
  const { data: vecinas } = useNochesVecinas(noche);

  const cargando = isLoading || ultima.isLoading;
  const fallo = error ?? ultima.error;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, paddingInferior]}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching && !isPlaceholderData}
          onRefresh={() => void refetch()}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <Text style={styles.titulo} accessibilityRole="header">
        Resumen de la noche
      </Text>
      {noche && (
        <View style={styles.selector}>
          <Flecha
            icono="chevron-back"
            etiqueta="Noche anterior"
            destino={vecinas?.anterior}
            onPress={setElegida}
          />
          <Text style={styles.fecha}>{formatNoche(diaDeNoche(noche))}</Text>
          <Flecha
            icono="chevron-forward"
            etiqueta="Noche siguiente"
            destino={vecinas?.siguiente}
            onPress={setElegida}
          />
        </View>
      )}

      {cargando && <LoadingState message="Cargando el resumen..." compact />}

      {!cargando && fallo && (
        <ErrorState
          title="No se puede cargar el resumen"
          message="Comprueba tu conexión e inténtalo de nuevo."
          onRetry={() => void (noche ? refetch() : ultima.refetch())}
          compact
        />
      )}

      {!cargando && !fallo && !data?.partidos.length && (
        <EmptyState
          icon="moon-outline"
          title="Sin partidos acabados"
          message="Cuando acabe el primer partido de la noche, el resumen saldrá aquí."
          compact
        />
      )}

      {data && data.partidos.length > 0 && (
        // Al cambiar de noche se ve la anterior, apagada, hasta que llega la nueva
        <View style={isPlaceholderData && styles.apagado}>
          <Contenido
            partidos={data.partidos}
            actuaciones={data.actuaciones}
            masIgualado={data.masIgualado}
            pendientes={data.pendientes}
          />
        </View>
      )}
    </ScrollView>
  );
}

function Contenido({
  partidos,
  actuaciones,
  masIgualado,
  pendientes,
}: {
  partidos: Game[];
  actuaciones: Actuacion[];
  masIgualado: Game | null;
  pendientes: number;
}) {
  const [mejor, ...resto] = actuaciones;
  const triplesDobles = actuaciones.filter(esTripleDoble);
  const { data: favoritos = [] } = useFavoritePlayerIds();
  const tuyos = actuaciones.filter((a) => favoritos.includes(a.playerId));

  return (
    <>
      {pendientes > 0 && (
        <Text style={styles.aviso}>
          {pendientes === 1
            ? 'Queda 1 partido por acabar: el resumen puede cambiar.'
            : `Quedan ${pendientes} partidos por acabar: el resumen puede cambiar.`}
        </Text>
      )}

      {mejor && (
        <View style={styles.seccion}>
          <MVPCard
            mvp={mejor}
            color={teamColor(equipoDe(mejor)?.abbreviation)}
            titulo="El mejor de la noche"
            pie={resultadoDe(mejor)}
          />
        </View>
      )}

      {tuyos.length > 0 && (
        <Seccion titulo="Tus jugadores">
          <Tarjeta>
            {tuyos.map((a) => (
              <ActuacionRow key={a.playerId} actuacion={a} />
            ))}
          </Tarjeta>
        </Seccion>
      )}

      {resto.length > 0 && (
        <Seccion titulo="Mejores actuaciones">
          <Tarjeta>
            {resto.slice(0, MEJORES).map((a) => (
              <ActuacionRow key={a.playerId} actuacion={a} />
            ))}
          </Tarjeta>
        </Seccion>
      )}

      {triplesDobles.length > 0 && (
        <Seccion titulo="Triples-dobles" cuenta={triplesDobles.length}>
          <Tarjeta>
            {triplesDobles.map((a) => (
              <ActuacionRow key={a.playerId} actuacion={a} />
            ))}
          </Tarjeta>
        </Seccion>
      )}

      {masIgualado && partidos.length > 1 && (
        <Seccion titulo="El partido más igualado">
          <GameCard game={masIgualado} />
          <Text style={styles.nota}>{comoSeDecidio(masIgualado)}.</Text>
        </Seccion>
      )}

      <Seccion titulo="Resultados" cuenta={partidos.length}>
        <Tarjeta>
          {partidos.map((g) => (
            <Resultado
              key={g.id}
              partido={g}
              actuaciones={actuaciones.filter((a) => a.partido.id === g.id)}
            />
          ))}
        </Tarjeta>
      </Seccion>
    </>
  );
}

function equipoDe({ teamId, partido }: Actuacion) {
  return [partido.homeTeam, partido.awayTeam].find((t) => t.id === teamId);
}

function Flecha({
  icono,
  etiqueta,
  destino,
  onPress,
}: {
  icono: 'chevron-back' | 'chevron-forward';
  etiqueta: string;
  destino?: string | null;
  onPress: (noche: string) => void;
}) {
  return (
    <Pressable
      onPress={() => destino && onPress(destino)}
      disabled={!destino}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: !destino }}
      hitSlop={6}
      style={({ pressed }) => [
        styles.flecha,
        pressed && styles.flechaPressed,
        !destino && styles.flechaApagada,
      ]}
    >
      <Ionicons name={icono} size={20} color={colors.text} />
    </Pressable>
  );
}

function Seccion({
  titulo,
  cuenta,
  children,
}: {
  titulo: string;
  cuenta?: number;
  children: ReactNode;
}) {
  return (
    <View style={styles.seccion}>
      <SectionHeader title={titulo} count={cuenta} />
      {children}
    </View>
  );
}

/** Filas en una tarjeta, separadas por una línea. */
function Tarjeta({ children }: { children: React.ReactElement[] }) {
  return (
    <View style={styles.tarjeta}>
      {children.map((hijo, i) => (
        <Fragment key={hijo.key ?? i}>
          {i > 0 && <View style={styles.separador} />}
          {hijo}
        </Fragment>
      ))}
    </View>
  );
}

/** Un resultado con el máximo anotador de cada equipo. */
function Resultado({ partido, actuaciones }: { partido: Game; actuaciones: Actuacion[] }) {
  const prorrogas = Math.max(0, (partido.period ?? 4) - 4);
  const lados = [
    { equipo: partido.awayTeam, puntos: partido.scoreAway, ajenos: partido.scoreHome },
    { equipo: partido.homeTeam, puntos: partido.scoreHome, ajenos: partido.scoreAway },
  ];

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/game/[id]', params: { id: partido.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${partido.awayTeam.name} ${partido.scoreAway}, ${partido.homeTeam.name} ${partido.scoreHome}`}
      style={({ pressed }) => [styles.resultado, pressed && styles.resultadoPressed]}
    >
      {lados.map(({ equipo, puntos, ajenos }) => {
        const gana = puntos > ajenos;
        const anotador = actuaciones
          .filter((a) => a.teamId === equipo.id)
          .sort((a, b) => b.points - a.points)[0];
        return (
          <View key={equipo.id} style={styles.resultadoLado}>
            <TeamLogo logoUrl={equipo.logoUrl} abbreviation={equipo.abbreviation} size={22} />
            <Text style={[styles.resultadoEquipo, !gana && styles.pierde]} numberOfLines={1}>
              {equipo.name}
            </Text>
            {anotador && (
              <Text style={styles.resultadoAnotador} numberOfLines={1}>
                {anotador.lastName} {anotador.points}
              </Text>
            )}
            <Text style={[styles.resultadoPuntos, !gana && styles.pierde]}>{puntos}</Text>
          </View>
        );
      })}
      {prorrogas > 0 && (
        <Text style={styles.prorroga}>
          {prorrogas === 1 ? 'Tras la prórroga' : `Tras ${prorrogas} prórrogas`}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  titulo: { ...type.screenTitle },
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
    marginBottom: spacing.lg,
  },
  fecha: {
    ...type.caption,
    flex: 1,
    textAlign: 'center',
  },
  flecha: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flechaPressed: { backgroundColor: colors.surfaceLight },
  flechaApagada: { opacity: 0.35 },
  apagado: { opacity: 0.5 },
  aviso: {
    ...type.caption,
    color: colors.warning,
    marginBottom: spacing.sm,
  },
  seccion: { marginBottom: spacing.xl },
  tarjeta: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    paddingHorizontal: spacing.md,
  },
  separador: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  nota: { ...type.caption, color: colors.textMuted },

  resultado: { paddingVertical: spacing.md, gap: spacing.xs },
  resultadoPressed: { opacity: 0.6 },
  resultadoLado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  resultadoEquipo: { ...type.teamName, flex: 1 },
  resultadoAnotador: {
    ...type.caption,
    flexShrink: 1,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  resultadoPuntos: {
    ...type.stat,
    fontFamily: fontFamily.bold,
    fontSize: 17,
    minWidth: 36,
    textAlign: 'right',
  },
  pierde: { color: colors.textMuted, fontFamily: fontFamily.semibold },
  prorroga: { ...type.label, fontSize: 12, color: colors.textMuted },
});
