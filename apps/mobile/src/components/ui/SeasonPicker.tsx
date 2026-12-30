import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { Trophy } from '@/components/ui/Trophy';
import { colors, fontFamily, fontSize, radius, spacing } from '@/constants/theme';

export type SeasonOption = {
  season: string;
  wonChampionship?: boolean;
  champion?: {
    name: string;
    abbreviation: string;
    logoUrl?: string;
  };
  featuredPlayers?: {
    name: string;
    photoUrl?: string;
  }[];
  /** Texto suelto junto a la temporada: "30.1 pts · 82 partidos". */
  detalle?: string;
};

function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? '') + (partes[1]?.[0] ?? '')).toUpperCase();
}

export function SeasonButton({
  season,
  onPress,
  wonChampionship,
  champion,
  prefijo = 'Temporada',
}: {
  season?: string;
  onPress: () => void;
  /** Lo que va delante del valor: "Temporada 2026-27", "Draft 2026". */
  prefijo?: string;
  wonChampionship?: boolean;
  champion?: SeasonOption['champion'];
}) {
  if (!season) return null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint="Cambia la temporada"
      style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
    >
      <Text style={styles.buttonText}>
        {prefijo} {season}
      </Text>

      {champion && (
        <>
          <TeamLogo
            logoUrl={champion.logoUrl}
            abbreviation={champion.abbreviation}
            size={22}
          />
          <Text style={styles.buttonChampion} numberOfLines={1}>
            {champion.name}
          </Text>
        </>
      )}

      {wonChampionship && (
        <Trophy award="champion" season={season} size={20} interactive={false} />
      )}
    </Pressable>
  );
}

export function SeasonPicker({
  visible,
  seasons,
  selected,
  onSelect,
  onClose,
  title = 'Temporada',
}: {
  visible: boolean;
  seasons: SeasonOption[];
  selected?: string;
  onSelect: (season: string) => void;
  onClose: () => void;
  title?: string;
}) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />
          <Text style={styles.title}>{title}</Text>
          <FlatList
            data={seasons}
            keyExtractor={(s) => s.season}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => onSelect(item.season)}
                accessibilityRole="button"
                accessibilityState={{ selected: item.season === selected }}
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              >
                <Text
                  style={[styles.rowText, item.season === selected && styles.rowTextActive]}
                >
                  {item.season}
                </Text>

                {/* Hueco flexible: con campeon lo ocupa el equipo, sin el
                    empuja el check hasta el borde derecho. */}
                <View style={styles.rowFill}>
                  {item.champion && (
                    <>
                      <TeamLogo
                        logoUrl={item.champion.logoUrl}
                        abbreviation={item.champion.abbreviation}
                        size={22}
                      />
                      <Text style={styles.championName} numberOfLines={1}>
                        {item.champion.name}
                      </Text>
                    </>
                  )}
                  {item.detalle && (
                    <Text style={styles.championName} numberOfLines={1}>
                      {item.detalle}
                    </Text>
                  )}
                  {item.featuredPlayers?.map((p, i) => (
                    <View key={p.name} style={styles.playerChip}>
                      {i > 0 && <Text style={styles.ampersand}>&</Text>}
                      <PlayerAvatar
                        photoUrl={p.photoUrl}
                        initials={iniciales(p.name)}
                        size={24}
                      />
                      <Text style={styles.championName} numberOfLines={1}>
                        {p.name}
                      </Text>
                    </View>
                  ))}
                </View>

                {item.wonChampionship && (
                  <Trophy
                    award="champion"
                    season={item.season}
                    size={22}
                    interactive={false}
                  />
                )}
                {item.season === selected && (
                  <Ionicons name="checkmark" size={18} color={colors.primary} />
                )}
              </Pressable>
            )}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: 40,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
  },
  buttonPressed: { backgroundColor: colors.surfaceLight },
  buttonText: {
    color: colors.text,
    fontSize: 15,
    fontFamily: fontFamily.semibold,
  },
  buttonChampion: {
    flexShrink: 1,
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    fontFamily: fontFamily.medium,
  },
  backdrop: {
    flex: 1,
    backgroundColor: colors.scrim,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '70%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: radius.full,
    backgroundColor: colors.borderStrong,
    marginBottom: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontFamily: fontFamily.bold,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  // La marca de seleccionado es el check; el fondo solo responde al toque
  rowActive: {},
  rowPressed: {
    backgroundColor: colors.surfaceLight,
  },
  rowText: {
    width: 78,
    color: colors.textSecondary,
    fontSize: fontSize.md,
    fontFamily: fontFamily.semibold,
  },
  rowFill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  playerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 1,
  },
  ampersand: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    marginRight: 2,
  },
  championName: {
    flexShrink: 1,
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontFamily: fontFamily.medium,
  },
  rowTextActive: {
    color: colors.text,
    fontFamily: fontFamily.bold,
  },
});
