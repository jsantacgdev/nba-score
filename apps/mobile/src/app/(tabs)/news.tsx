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
import { Image } from 'expo-image';
import { router, useIsFocused } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { openBrowserAsync, WebBrowserPresentationStyle } from 'expo-web-browser';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { SearchButton } from '@/components/ui/SearchButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { EmptyState } from '@/components/ui/EmptyState';
import { useNovedades } from '@/hooks/useNews';
import { esBaja, estadoLesion, tituloLesion } from '@/constants/injuries';
import { sentidoMovimiento, tipoMovimiento } from '@/constants/movements';
import { formatRelative } from '@/lib/format';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';
import type { FeedEntry, FeedKind } from '@/types/domain';

/**
 * Novedades: lo que pasa cuando no hay partido.
 *
 * Tres fuentes en un solo hilo por fecha: los titulares de ESPN Deportes,
 * las lesiones vigentes y los movimientos. Van juntas a proposito, porque
 * muchas veces cuentan lo mismo desde tres sitios: el corte aparece como
 * movimiento, la lesion que lo explica como parte medico y el titular lo
 * remata.
 *
 * El filtro existe porque los tres ritmos son muy distintos. Los titulares
 * salen cada pocas horas y las lesiones se reportan a dias vista, asi que
 * sin filtro las lesiones no llegan a asomar.
 */

const FILTROS: { kind?: FeedKind; label: string }[] = [
  { kind: undefined, label: 'Todo' },
  { kind: 'news', label: 'Noticias' },
  { kind: 'movement', label: 'Movimientos' },
  { kind: 'injury', label: 'Lesiones' },
];

export default function NewsScreen() {
  const [filtro, setFiltro] = useState<FeedKind | undefined>(undefined);
  // Las pestañas se quedan montadas, asi que hay que decirle al hilo
  // cuando esta delante para que no siga refrescando desde el fondo
  const enPantalla = useIsFocused();
  const { data, isLoading, isRefetching, refetch, error } = useNovedades(
    filtro,
    60,
    enPantalla,
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <Text style={styles.title} accessibilityRole="header">
          Novedades
        </Text>
        <SearchButton />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
        contentContainerStyle={styles.chips}
      >
        {FILTROS.map((f) => (
          <Pressable
            key={f.label}
            onPress={() => setFiltro(f.kind)}
            accessibilityRole="button"
            accessibilityState={{ selected: filtro === f.kind }}
            style={({ pressed }) => [
              styles.chip,
              pressed && filtro !== f.kind && styles.chipPressed,
              filtro === f.kind && styles.chipActive,
            ]}
          >
            <Text style={[styles.chipText, filtro === f.kind && styles.chipTextActive]}>
              {f.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {isLoading && <LoadingState message="Cargando novedades..." compact />}

      {error && (
        <ErrorState
          title="No se pueden cargar las novedades"
          message="Comprueba tu conexión o inténtalo de nuevo en unos segundos."
          onRetry={refetch}
          compact
        />
      )}

      {!isLoading && !error && (data ?? []).length === 0 && (
        <EmptyState
          icon="newspaper-outline"
          title="Sin novedades"
          message="No hay nada nuevo registrado por ahora."
          compact
        />
      )}

      <FlatList
        data={data ?? []}
        keyExtractor={(e) => `${e.kind}-${e.id}`}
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
          <View style={index > 0 && styles.conLinea}>
            <FilaNovedad entry={item} />
          </View>
        )}
      />
    </SafeAreaView>
  );
}

function FilaNovedad({ entry }: { entry: FeedEntry }) {
  if (entry.kind === 'news') return <NoticiaRow entry={entry} />;
  if (entry.kind === 'injury') return <LesionRow entry={entry} />;
  if (entry.teams && entry.dealId) return <TraspasoRow entry={entry} />;
  return <MovimientoRow entry={entry} />;
}

// ============================================
// Noticia
// ============================================

function NoticiaRow({ entry }: { entry: FeedEntry }) {
  const abrible = !!entry.link;

  return (
    <Pressable
      disabled={!abrible}
      accessibilityRole={abrible ? 'link' : undefined}
      onPress={() => {
        if (entry.link) {
          openBrowserAsync(entry.link, {
            presentationStyle: WebBrowserPresentationStyle.AUTOMATIC,
          });
        }
      }}
      style={({ pressed }) => [styles.fila, pressed && abrible && styles.filaPressed]}
    >
      <View style={styles.noticiaFila}>
        <View style={styles.noticiaTexto}>
          <Text style={styles.noticiaTitular} numberOfLines={3}>
            {entry.title}
          </Text>
          {entry.detail ? (
            <Text style={styles.noticiaResumen} numberOfLines={2}>
              {entry.detail}
            </Text>
          ) : null}
          <Text style={styles.fecha}>ESPN · {formatRelative(entry.happenedAt)}</Text>
        </View>

        {entry.imageUrl ? (
          <Image source={{ uri: entry.imageUrl }} style={styles.noticiaImagen} contentFit="cover" />
        ) : null}
      </View>
    </Pressable>
  );
}

// ============================================
// Lesion
// ============================================

function LesionRow({ entry }: { entry: FeedEntry }) {
  const abrible = !!entry.playerId;
  const estado = estadoLesion(entry.subtitle);
  const lugar = [tituloLesion(entry.injuryType, entry.injurySide), entry.team?.abbreviation]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      disabled={!abrible}
      accessibilityRole={abrible ? 'button' : undefined}
      onPress={() => {
        if (entry.playerId) {
          router.push({ pathname: '/player/[id]', params: { id: entry.playerId } });
        }
      }}
      style={({ pressed }) => [styles.fila, pressed && abrible && styles.filaPressed]}
    >
      <View style={styles.filaPrincipal}>
        <PlayerAvatar photoUrl={entry.photoUrl} initials={iniciales(entry.title)} size={40} />

        <View style={styles.centro}>
          <Text style={styles.nombre} numberOfLines={1}>
            {entry.title}
          </Text>
          <Text style={styles.subTexto} numberOfLines={1}>
            {lugar}
          </Text>
        </View>

        <View style={styles.lateral}>
          {estado ? (
            // Baja en rojo; día a día, duda y el resto en ámbar
            <Text
              style={[styles.estado, esBaja(entry.subtitle) ? styles.estadoBaja : styles.estadoDuda]}
            >
              {estado}
            </Text>
          ) : null}
          <Text style={styles.fecha}>{formatRelative(entry.happenedAt)}</Text>
        </View>
      </View>
    </Pressable>
  );
}

// ============================================
// Movimiento
// ============================================

function MovimientoRow({ entry }: { entry: FeedEntry }) {
  // El detalle de un traspaso solo existe cuando la NBA agrupo sus piezas
  const alTraspaso = !!entry.dealId && entry.subtitle === 'Trade';
  const abrible = alTraspaso || !!entry.playerId;
  const { desde, hasta } = sentidoMovimiento(entry.subtitle ?? '', entry.team, entry.otherTeam);

  return (
    <Pressable
      disabled={!abrible}
      accessibilityRole={abrible ? 'button' : undefined}
      onPress={() => {
        if (alTraspaso && entry.dealId) {
          router.push({ pathname: '/deal/[id]', params: { id: entry.dealId } });
        } else if (entry.playerId) {
          router.push({ pathname: '/player/[id]', params: { id: entry.playerId } });
        }
      }}
      style={({ pressed }) => [styles.fila, pressed && abrible && styles.filaPressed]}
    >
      <View style={styles.filaPrincipal}>
        {entry.playerName ? (
          <PlayerAvatar photoUrl={entry.photoUrl} initials={iniciales(entry.title)} size={40} />
        ) : (
          <View style={styles.iconoDraft}>
            <Ionicons name="swap-horizontal" size={20} color={colors.textSecondary} />
          </View>
        )}

        <View style={styles.centro}>
          <Text style={styles.nombre} numberOfLines={1}>
            {entry.title}
          </Text>
          <View style={styles.equipos}>
            {desde && (
              <>
                <TeamLogo logoUrl={desde.logoUrl} abbreviation={desde.abbreviation} size={18} />
                <Text style={styles.subTexto}>{desde.abbreviation}</Text>
              </>
            )}
            {/* La flecha solo con origen y destino: una firma es solo el equipo nuevo */}
            {desde && hasta && <Ionicons name="arrow-forward" size={13} color={colors.textMuted} />}
            {hasta && (
              <>
                <TeamLogo logoUrl={hasta.logoUrl} abbreviation={hasta.abbreviation} size={18} />
                <Text style={styles.subTexto}>{hasta.abbreviation}</Text>
              </>
            )}
          </View>
        </View>

        <View style={styles.lateral}>
          {entry.subtitle ? (
            <Text style={styles.tipo}>{tipoMovimiento(entry.subtitle, entry.detail)}</Text>
          ) : null}
          <Text style={styles.fecha}>{formatRelative(entry.happenedAt)}</Text>
        </View>
      </View>
    </Pressable>
  );
}

// ============================================
// Traspaso
// ============================================

/**
 * Una operación entera en una fila: los equipos que intervienen, con
 * flechas en los dos sentidos porque todos dan y todos reciben. Quién va a
 * dónde se ve al tocarla.
 */
function TraspasoRow({ entry }: { entry: FeedEntry }) {
  const equipos = entry.teams ?? [];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Traspaso entre ${equipos.map((t) => t.abbreviation).join(' y ')}`}
      onPress={() => {
        if (entry.dealId) {
          router.push({ pathname: '/deal/[id]', params: { id: entry.dealId } });
        }
      }}
      style={({ pressed }) => [styles.fila, pressed && styles.filaPressed]}
    >
      <View style={styles.filaPrincipal}>
        <View style={styles.iconoDraft}>
          <Ionicons name="swap-horizontal" size={20} color={colors.primary} />
        </View>

        <View style={styles.centro}>
          <Text style={styles.nombre} numberOfLines={1}>
            {entry.title}
          </Text>
          <View style={styles.equipos}>
            {equipos.map((equipo, i) => (
              <View key={equipo.id} style={styles.equipos}>
                {i > 0 && (
                  <Ionicons name="swap-horizontal" size={14} color={colors.textMuted} />
                )}
                <TeamLogo logoUrl={equipo.logoUrl} abbreviation={equipo.abbreviation} size={18} />
                <Text style={styles.subTexto}>{equipo.abbreviation}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.lateral}>
          <Text style={styles.fecha}>{formatRelative(entry.happenedAt)}</Text>
        </View>
      </View>
    </Pressable>
  );
}

function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? '') + (partes[1]?.[0] ?? '')).toUpperCase();
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  title: {
    ...type.screenTitle,
  },

  chipsScroll: { flexGrow: 0, flexShrink: 0 },
  chips: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
    alignItems: 'center',
  },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  chipPressed: { backgroundColor: colors.surfaceLight },
  chipActive: { backgroundColor: colors.primary },
  chipText: {
    ...type.label,
    fontSize: 14,
  },
  // Texto oscuro sobre ámbar: el blanco no tiene contraste suficiente
  chipTextActive: { color: colors.background, fontFamily: fontFamily.semibold },

  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
  conLinea: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  fila: {
    paddingVertical: spacing.md,
  },
  filaPressed: { backgroundColor: colors.surface },

  noticiaFila: { flexDirection: 'row', gap: spacing.md },
  noticiaTexto: { flex: 1, gap: spacing.xs },
  noticiaTitular: {
    color: colors.text,
    fontSize: 16,
    fontFamily: fontFamily.semibold,
    lineHeight: 22,
  },
  noticiaResumen: {
    ...type.caption,
    fontFamily: fontFamily.regular,
    lineHeight: 18,
  },
  noticiaImagen: {
    width: 76,
    height: 76,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceLight,
  },

  filaPrincipal: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  centro: { flex: 1, gap: 2 },
  nombre: {
    ...type.teamName,
    fontSize: 16,
  },
  subTexto: {
    ...type.caption,
    fontFamily: fontFamily.regular,
  },
  equipos: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  iconoDraft: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  lateral: { alignItems: 'flex-end', gap: 2 },
  estado: {
    fontSize: 13,
    fontFamily: fontFamily.semibold,
  },
  estadoBaja: { color: colors.danger },
  estadoDuda: { color: colors.warning },
  tipo: {
    ...type.label,
    fontFamily: fontFamily.semibold,
    color: colors.textSecondary,
  },
  fecha: {
    ...type.caption,
    fontSize: 12,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
  },
});
