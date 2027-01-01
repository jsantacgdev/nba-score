import { FlatList, RefreshControl, StyleSheet } from 'react-native';
import { LeaderRow } from '@/components/leaders/LeaderRow';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { useAllTimeLeaders } from '@/hooks/useLeaders';
import { esPorcentaje } from '@/lib/minimosDeTiro';
import { miles } from '@/lib/rachas';
import { colors, spacing } from '@/constants/theme';
import type { LeaderStat } from '@/types/domain';

/** Los cien que más han sumado de una estadística en la historia de la NBA. */
export function HistoricoView({ stat }: { stat: LeaderStat }) {
  const { data, isLoading, isRefetching, refetch, error } = useAllTimeLeaders(stat);

  if (isLoading) return <LoadingState message="Cargando el histórico..." compact />;

  if (error) {
    return (
      <ErrorState
        title="No se puede cargar el histórico"
        message="Comprueba tu conexión o inténtalo de nuevo en unos segundos."
        onRetry={refetch}
        compact
      />
    );
  }

  return (
    <FlatList
      // Al cambiar de estadística se empieza otra vez por el primero
      key={stat}
      data={data ?? []}
      keyExtractor={(l) => l.playerId}
      contentContainerStyle={styles.list}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={() => void refetch()}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
      renderItem={({ item, index }) => (
        <LeaderRow
          entry={item}
          stat={stat}
          valor={esPorcentaje(stat) ? (item.total * 100).toFixed(1) : miles(item.total)}
          primero={index === 0}
          conFicha={item.conFicha}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
});
