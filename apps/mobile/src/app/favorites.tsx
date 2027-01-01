import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { GameCard } from '@/components/game/GameCard';
import { SearchButton } from '@/components/ui/SearchButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { ActuacionRow } from '@/components/game/ActuacionRow';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';
import { useFavoritePlayerIds, useFavoriteTeamIds } from '@/hooks/useFavorites';
import { useFavoritePlayers } from '@/hooks/useFavoritePlayers';
import { useFavoritesTimeline } from '@/hooks/useFavoritesTimeline';
import { useNotificationsEnabled, useToggleNotifications } from '@/hooks/useNotifications';
import { formatDayMonth } from '@/lib/format';
import { esDeAnoche } from '@/lib/noche';
import { avisosDisponibles } from '@/lib/notifications';
import { colors, fontFamily, fontSize, radius, spacing, type } from '@/constants/theme';
import type { FavoritePlayer } from '@/types/domain';

export default function FavoritesScreen() {
  const { data: favoriteIds = [], isLoading: loadingIds } = useFavoriteTeamIds();
  const {
    data: games,
    isLoading: loadingGames,
    error,
    refetch,
    isRefetching,
  } = useFavoritesTimeline();

  const { data: playerIds = [], isLoading: loadingPlayerIds } = useFavoritePlayerIds();
  const jugadores = useFavoritePlayers();

  const isLoading = loadingIds || loadingGames || loadingPlayerIds || jugadores.isLoading;
  const fallo = error ?? jugadores.error;
  const sigueAlguno = favoriteIds.length > 0 || playerIds.length > 0;

  const recargar = () => {
    if (favoriteIds.length > 0) void refetch();
    if (playerIds.length > 0) void jugadores.refetch();
  };

  const { data: avisosActivos = false } = useNotificationsEnabled();
  const alternarAvisos = useToggleNotifications();

  // Separar partidos en próximos y pasados
  const now = new Date();
  const upcoming = (games ?? [])
    .filter((g) => g.startsAt >= now || g.status === 'live')
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const past = (games ?? [])
    .filter((g) => g.startsAt < now && g.status !== 'live')
    .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime());

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <View style={styles.titleRow}>
        <Text style={styles.title} accessibilityRole="header">
          Favoritos
        </Text>
        <SearchButton />
      </View>

      {avisosDisponibles && sigueAlguno && (
        <View style={styles.avisoCard}>
          <Ionicons
            name={avisosActivos ? 'notifications' : 'notifications-off-outline'}
            size={22}
            color={avisosActivos ? colors.primary : colors.textMuted}
          />
          <View style={styles.avisoTexto}>
            <Text style={styles.avisoTitulo}>Avisos</Text>
            <Text style={styles.avisoDetalle}>
              {textoAvisos(favoriteIds.length > 0, playerIds.length > 0)}
            </Text>
          </View>
          <Switch
            value={avisosActivos}
            onValueChange={(v) => alternarAvisos.mutate(v)}
            accessibilityLabel="Avisos de tus favoritos"
            disabled={alternarAvisos.isPending}
            trackColor={{ false: colors.surfaceLight, true: colors.primaryDark }}
            thumbColor={avisosActivos ? colors.primary : colors.textMuted}
          />
        </View>
      )}

      {alternarAvisos.isError && (
        <Text style={styles.avisoDenegado}>
          No se han podido activar los avisos. Comprueba la conexión e inténtalo de nuevo.
        </Text>
      )}

      {alternarAvisos.data?.denegado && (
        <Text style={styles.avisoDenegado}>
          Android ha bloqueado los avisos. Actívalos en los ajustes del sistema.
        </Text>
      )}

      {/* Estado: cargando */}
      {isLoading && sigueAlguno && <LoadingState message="Cargando favoritos..." />}

      {/* Estado: error */}
      {!isLoading && fallo && (
        <ErrorState
          title="No se pueden cargar los favoritos"
          message="Comprueba tu conexión e inténtalo de nuevo."
          onRetry={recargar}
        />
      )}

      {/* Estado: sin favoritos */}
      {!isLoading && !sigueAlguno && (
        <View style={styles.emptyWrapper}>
          <EmptyState
            icon="star-outline"
            title="Aún no sigues a nadie"
            message="Marca con la estrella tus equipos y jugadores preferidos para verlos aquí."
            action={
              <View style={styles.acciones}>
                <Accion texto="Ver equipos" onPress={() => router.push('/(tabs)/teams')} />
                <Accion texto="Buscar jugadores" onPress={() => router.push('/search')} />
              </View>
            }
          />
        </View>
      )}

      {/* Estado: con equipos pero sin partidos */}
      {!isLoading &&
        !fallo &&
        favoriteIds.length > 0 &&
        playerIds.length === 0 &&
        upcoming.length === 0 &&
        past.length === 0 && (
          <View style={styles.emptyWrapper}>
            <EmptyState
              icon="calendar-outline"
              title="Sin partidos cercanos"
              message="No hay partidos de tus equipos favoritos en las próximas semanas."
            />
          </View>
        )}

      {/* Jugadores y partidos */}
      {!isLoading &&
        !fallo &&
        (playerIds.length > 0 || upcoming.length > 0 || past.length > 0) && (
          <FlatList
            data={[]}
            renderItem={() => null}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={isRefetching || jugadores.isRefetching}
                onRefresh={recargar}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            }
            ListHeaderComponent={
              <View>
                {jugadores.data && playerIds.length > 0 && (
                  <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Tus jugadores</Text>
                    <View style={styles.tarjeta}>
                      {jugadores.data.map((j, i) => (
                        <View key={j.playerId} style={i > 0 && styles.conSeparador}>
                          <FilaJugador jugador={j} />
                        </View>
                      ))}
                    </View>
                  </View>
                )}

                {/* Próximos partidos */}
                {upcoming.length > 0 && (
                  <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Próximos partidos</Text>
                    {upcoming.map((g) => (
                      <GameCard key={g.id} game={g} showDate />
                    ))}
                  </View>
                )}

                {/* Pasados */}
                {past.length > 0 && (
                  <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Últimos partidos</Text>
                    {past.map((g) => (
                      <GameCard key={g.id} game={g} showDate />
                    ))}
                  </View>
                )}
              </View>
            }
          />
        )}
    </SafeAreaView>
  );
}

function textoAvisos(equipos: boolean, jugadores: boolean): string {
  if (!jugadores) return 'Inicio y final de los partidos, traspasos y bajas importantes de tus equipos';
  if (!equipos) return 'Lo que hacen tus jugadores en cada partido, sus bajas y sus cambios de equipo';
  return 'Partidos, traspasos y bajas importantes de tus equipos, y todo lo de tus jugadores';
}

function FilaJugador({ jugador }: { jugador: FavoritePlayer }) {
  if (jugador.ultima) {
    const { startsAt } = jugador.ultima.partido;
    return (
      <ActuacionRow
        actuacion={jugador.ultima}
        cuando={esDeAnoche(startsAt) ? 'Anoche' : formatDayMonth(startsAt)}
      />
    );
  }

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/player/[id]', params: { id: jugador.playerId } })}
      accessibilityRole="button"
      style={({ pressed }) => [styles.sinJugar, pressed && styles.sinJugarPressed]}
    >
      <PlayerAvatar
        photoUrl={jugador.photoUrl}
        initials={`${jugador.firstName[0] ?? ''}${jugador.lastName[0] ?? ''}`}
        size={44}
      />
      <View style={styles.sinJugarTextos}>
        <Text style={styles.sinJugarNombre} numberOfLines={1}>
          {jugador.firstName} {jugador.lastName}
        </Text>
        <Text style={styles.sinJugarDetalle}>Sin jugar en el último mes</Text>
      </View>
    </Pressable>
  );
}

function Accion({ texto, onPress }: { texto: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.actionButton, pressed && styles.actionButtonPressed]}
    >
      <Text style={styles.actionButtonText}>{texto}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  avisoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    padding: spacing.lg,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  avisoTexto: { flex: 1 },
  avisoTitulo: {
    color: colors.text,
    fontSize: fontSize.md,
    fontFamily: fontFamily.semibold,
  },
  avisoDetalle: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.regular,
    marginTop: 2,
  },
  avisoDenegado: {
    color: colors.danger,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.regular,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  title: {
    ...type.screenTitle,
  },
  listContent: {
    padding: spacing.lg,
    paddingTop: spacing.sm,
  },
  section: {
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    ...type.sectionLabel,
    marginBottom: spacing.md,
  },
  tarjeta: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    paddingHorizontal: spacing.md,
  },
  conSeparador: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  sinJugar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  sinJugarPressed: { opacity: 0.6 },
  sinJugarTextos: { flex: 1 },
  sinJugarNombre: { ...type.teamName },
  sinJugarDetalle: {
    ...type.caption,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
  },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.md },
  emptyWrapper: {
    flex: 1,
    justifyContent: 'center',
  },
  actionButton: {
    minHeight: 44,
    justifyContent: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
  },
  actionButtonPressed: {
    backgroundColor: colors.primaryDark,
  },
  actionButtonText: {
    color: colors.background,
    fontSize: 15,
    fontFamily: fontFamily.semibold,
  },
});
