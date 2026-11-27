import { Fragment } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTeams } from '@/hooks/useTeams';
import { colors, radius, spacing, type } from '@/constants/theme';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { router } from 'expo-router';
import { FavoriteTeamButton } from '@/components/ui/FavoriteButton';
import { Ionicons } from '@expo/vector-icons';
import { SearchButton } from '@/components/ui/SearchButton';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import type { Team } from '@/types/domain';

export default function TeamsScreen() {
  const { data: teams, isLoading, error, refetch } = useTeams();

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <LoadingState message="Cargando equipos..." />
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <ErrorState
          title="No se pueden cargar los equipos"
          message="Comprueba tu conexión a internet e inténtalo de nuevo."
          onRetry={refetch}
        />
      </SafeAreaView>
    );
  }

  const eastTeams = teams?.filter((t) => t.conference === 'East') ?? [];
  const westTeams = teams?.filter((t) => t.conference === 'West') ?? [];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <FlatList
        data={[]}
        renderItem={() => null}
        ListHeaderComponent={
          <View style={styles.content}>
            <View style={styles.titleRow}>
              <Text style={styles.title} accessibilityRole="header">
                Equipos
              </Text>
              <View style={styles.titleActions}>
                {/* Unico acceso a favoritos desde que dejo de ser pestaña */}
                <Pressable
                  onPress={() => router.push('/(tabs)/favorites')}
                  accessibilityRole="button"
                  accessibilityLabel="Favoritos"
                  hitSlop={8}
                  style={({ pressed }) => [styles.favAcceso, pressed && styles.favAccesoPressed]}
                >
                  <Ionicons name="star" size={18} color={colors.primary} />
                </Pressable>
                <SearchButton />
              </View>
            </View>

            <Conferencia titulo="Conferencia Este" equipos={eastTeams} />
            <Conferencia titulo="Conferencia Oeste" equipos={westTeams} />
          </View>
        }
      />
    </SafeAreaView>
  );
}

/** Una conferencia: un solo bloque con filas separadas por línea fina. */
function Conferencia({ titulo, equipos }: { titulo: string; equipos: Team[] }) {
  return (
    <View style={styles.section}>
      <SectionHeader title={titulo} />
      <View style={styles.bloque}>
        {equipos.map((team, i) => (
          <Fragment key={team.id}>
            {i > 0 && <View style={styles.separador} />}
            <Pressable
              onPress={() => router.push(`/team/${team.id}`)}
              accessibilityRole="button"
              accessibilityLabel={team.fullName}
              style={({ pressed }) => [styles.fila, pressed && styles.filaPressed]}
            >
              <TeamLogo logoUrl={team.logoUrl} abbreviation={team.abbreviation} size={32} />
              <View style={styles.teamInfo}>
                <Text style={styles.teamName}>{team.name}</Text>
                <Text style={styles.teamCity}>{team.city}</Text>
              </View>
              <FavoriteTeamButton teamId={team.id} size={20} />
            </Pressable>
          </Fragment>
        ))}
      </View>
    </View>
  );
}

const LOGO = 32;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    paddingTop: spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  title: {
    ...type.screenTitle,
  },
  titleActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  favAcceso: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  favAccesoPressed: { backgroundColor: colors.surfaceLight },
  section: {
    marginBottom: spacing.xl,
  },
  bloque: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 60,
    paddingHorizontal: spacing.lg,
  },
  filaPressed: {
    backgroundColor: colors.surfaceLight,
  },
  // La línea empieza donde el texto, no bajo el escudo
  separador: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginLeft: spacing.lg + LOGO + spacing.md,
  },
  teamInfo: {
    flex: 1,
  },
  teamName: {
    ...type.teamName,
    fontSize: 16,
  },
  teamCity: {
    ...type.caption,
    color: colors.textMuted,
  },
});
