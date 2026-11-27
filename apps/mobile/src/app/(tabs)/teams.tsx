import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTeams } from '@/hooks/useTeams';
import { colors, fontSize, fontFamily, radius, spacing } from '@/constants/theme';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { router } from 'expo-router';
import { FavoriteTeamButton } from '@/components/ui/FavoriteButton';
import { Ionicons } from '@expo/vector-icons';
import { SearchButton } from '@/components/ui/SearchButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';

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
              <Text style={styles.title}>Equipos</Text>
              <View style={styles.titleActions}>
                {/* Unico acceso a favoritos desde que dejo de ser pestaña */}
                <Pressable
                  onPress={() => router.push('/(tabs)/favorites')}
                  hitSlop={8}
                  style={({ pressed }) => [styles.favAcceso, pressed && styles.favAccesoPressed]}
                >
                  <Ionicons name="star" size={20} color={colors.primary} />
                </Pressable>
                <SearchButton />
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.conferenceTitle}>Conferencia Este</Text>
              {eastTeams.map((team) => (
                <Pressable
                  key={team.id}
                  onPress={() => router.push(`/team/${team.id}`)}
                  style={({ pressed }) => [styles.teamCard, pressed && styles.teamCardPressed]}
                >
                  <TeamLogo logoUrl={team.logoUrl} abbreviation={team.abbreviation} size={48} />
                  <View style={styles.teamInfo}>
                    <Text style={styles.teamCity}>{team.city}</Text>
                    <Text style={styles.teamName}>{team.name}</Text>
                  </View>
                  <FavoriteTeamButton teamId={team.id} size={22} />
                </Pressable>
              ))}
            </View>

            <View style={styles.section}>
              <Text style={styles.conferenceTitle}>Conferencia Oeste</Text>
              {westTeams.map((team) => (
                <Pressable
                  key={team.id}
                  onPress={() => router.push(`/team/${team.id}`)}
                  style={({ pressed }) => [styles.teamCard, pressed && styles.teamCardPressed]}
                >
                  <TeamLogo logoUrl={team.logoUrl} abbreviation={team.abbreviation} size={48} />
                  <View style={styles.teamInfo}>
                    <Text style={styles.teamCity}>{team.city}</Text>
                    <Text style={styles.teamName}>{team.name}</Text>
                  </View>
                  <FavoriteTeamButton teamId={team.id} size={22} />
                </Pressable>
              ))}
            </View>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xxxl,
    fontFamily: fontFamily.displayBold,
    marginBottom: spacing.lg,
  },
  section: {
    marginBottom: spacing.lg,
  },
  conferenceTitle: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    fontFamily: fontFamily.displayBold,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: spacing.md,
  },
  teamCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  teamCardPressed: {
    opacity: 0.7,
  },
  teamLogoPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  teamLogoText: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontFamily: fontFamily.displayBold,
  },
  teamInfo: {
    flex: 1,
  },
  teamCity: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
  },
  teamName: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontFamily: fontFamily.displaySemibold,
  },
  titleActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  favAcceso: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  favAccesoPressed: { opacity: 0.7 },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
});
