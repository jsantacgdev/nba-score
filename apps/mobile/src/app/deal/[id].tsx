import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { LoadingState } from '@/components/ui/LoadingState';
import { EmptyState } from '@/components/ui/EmptyState';
import { useDealDetail } from '@/hooks/useMovements';
import { formatDateDMY } from '@/lib/format';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';
import type { DealEntry } from '@/types/domain';
import { usePaddingInferior } from '@/hooks/useBottomInset';

/**
 * Como se nombra una eleccion de draft.
 *
 * La ronda y el año salen de Basketball-Reference; el feed de la NBA dice
 * siempre "draft consideration". Sin ese detalle se deja el nombre
 * generico, que es preferible a arriesgar una ronda equivocada.
 *
 * Una fila puede esconder varias elecciones: la NBA anota un unico "draft
 * consideration" por equipo receptor, asi que las cuatro rondas que
 * Filadelfia mando a Boston por Jaylen Brown son una sola linea. Cuando
 * pasa eso se dice cuantas son y se desglosan debajo.
 */
function elecciones(pieza: DealEntry): { año?: number; ronda: number }[] {
  if (!pieza.draftNote) return [];
  return pieza.draftNote.split('|').map((trozo) => {
    const [año, ronda] = trozo.split(':');
    return { año: año === '?' ? undefined : Number(año), ronda: Number(ronda) };
  });
}

function etiquetaEleccion(pieza: DealEntry): string {
  const lista = elecciones(pieza);
  if (lista.length > 1) return `${lista.length} elecciones de draft`;
  if (!pieza.draftRound) return 'Elección de draft';
  const ronda = `Elección de ${pieza.draftRound}ª ronda`;
  return pieza.draftPickYear ? `${ronda} · ${pieza.draftPickYear}` : ronda;
}

/** Desglose "1ª 2028 · 2ª 2028 · ..." cuando hay mas de una. */
function desgloseEleccion(pieza: DealEntry): string | null {
  const lista = elecciones(pieza);
  if (lista.length < 2) return null;
  return lista.map((e) => `${e.ronda}ª ${e.año ?? ''}`.trim()).join(' · ');
}

function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? '') + (partes[1]?.[0] ?? '')).toUpperCase();
}

export default function DealScreen() {
  const paddingInferior = usePaddingInferior();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: piezas, isLoading } = useDealDetail(id);

  const porEquipo = new Map<string, DealEntry[]>();
  for (const p of piezas ?? []) {
    const clave = p.toTeam?.id ?? 'sin-equipo';
    if (!porEquipo.has(clave)) porEquipo.set(clave, []);
    porEquipo.get(clave)!.push(p);
  }
  const bloques = Array.from(porEquipo.values());
  const fecha = piezas?.[0]?.date;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.title} accessibilityRole="header">
            Traspaso
          </Text>
          {fecha && <Text style={styles.subtitle}>{formatDateDMY(fecha)}</Text>}
        </View>
        <Pressable
          onPress={() => router.back()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
        >
          <Ionicons name="close" size={22} color={colors.text} />
        </Pressable>
      </View>

      {isLoading && <LoadingState message="Cargando operación..." />}

      {!isLoading && bloques.length === 0 && (
        <EmptyState
          icon="swap-horizontal-outline"
          title="Sin detalles"
          message="No hay piezas registradas para esta operación."
        />
      )}

      <FlatList
        data={bloques}
        keyExtractor={(b) => b[0]?.toTeam?.id ?? 'sin-equipo'}
        contentContainerStyle={[styles.list, paddingInferior]}
        renderItem={({ item }) => <BloqueEquipo piezas={item} />}
      />
    </SafeAreaView>
  );
}

function BloqueEquipo({ piezas }: { piezas: DealEntry[] }) {
  const equipo = piezas[0]?.toTeam;

  return (
    <View style={styles.bloque}>
      <View style={styles.bloqueHeader}>
        <TeamLogo logoUrl={equipo?.logoUrl} abbreviation={equipo?.abbreviation ?? '?'} size={28} />
        <Text style={styles.bloqueTitulo} accessibilityRole="header">
          {equipo?.name || equipo?.abbreviation} <Text style={styles.bloqueRecibe}>recibe</Text>
        </Text>
      </View>

      {piezas.map((p) => (
        <Pressable
          key={p.id}
          disabled={!p.playerId}
          onPress={() =>
            p.playerId &&
            router.push({ pathname: '/player/[id]', params: { id: p.playerId } })
          }
          accessibilityRole={p.playerId ? 'button' : undefined}
          style={({ pressed }) => [styles.pieza, pressed && p.playerId && styles.piezaPressed]}
        >
          {p.isDraftPick ? (
            <View style={styles.draftIcono}>
              <Ionicons name="document-text-outline" size={18} color={colors.textSecondary} />
            </View>
          ) : (
            <PlayerAvatar
              photoUrl={p.photoUrl}
              initials={iniciales(p.playerName ?? '?')}
              size={34}
            />
          )}

          <View style={styles.piezaInfo}>
            <Text style={styles.piezaNombre} numberOfLines={1}>
              {p.isDraftPick ? etiquetaEleccion(p) : p.playerName}
            </Text>
            {desgloseEleccion(p) && (
              <Text style={styles.desglose}>{desgloseEleccion(p)}</Text>
            )}
            {p.fromTeam && (
              <View style={styles.desde}>
                <Text style={styles.desdeTexto}>de</Text>
                <TeamLogo
                  logoUrl={p.fromTeam.logoUrl}
                  abbreviation={p.fromTeam.abbreviation}
                  size={14}
                />
                <Text style={styles.desdeEquipo}>{p.fromTeam.abbreviation}</Text>
              </View>
            )}
          </View>

        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  // Cerrar a la derecha, donde se cierra una hoja; el título a la izquierda
  close: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closePressed: { backgroundColor: colors.surfaceLight },
  title: {
    ...type.screenTitle,
  },
  subtitle: {
    ...type.caption,
    fontFamily: fontFamily.regular,
    marginTop: 2,
  },
  list: { padding: spacing.lg, gap: spacing.md },
  bloque: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  bloqueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
  bloqueTitulo: {
    ...type.sectionLabel,
    flex: 1,
  },
  bloqueRecibe: {
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
  },
  pieza: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  piezaPressed: { backgroundColor: colors.surfaceLight },
  draftIcono: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceLight,
  },
  piezaInfo: { flex: 1 },
  piezaNombre: {
    ...type.teamName,
  },
  desglose: {
    ...type.caption,
    fontFamily: fontFamily.regular,
    marginTop: 2,
  },
  desde: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: 2,
  },
  desdeTexto: {
    ...type.caption,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
  },
  desdeEquipo: {
    ...type.caption,
    fontFamily: fontFamily.medium,
  },
});
