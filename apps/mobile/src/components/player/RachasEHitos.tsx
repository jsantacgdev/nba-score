import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { formatDayMonth } from '@/lib/format';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';
import type { Hito, Racha } from '@/types/domain';

type Icono = ComponentProps<typeof Ionicons>['name'];

const ICONO_HITO: Record<Hito['tipo'], { icono: Icono; color: string }> = {
  record: { icono: 'trophy', color: colors.warning },
  alcanzado: { icono: 'ribbon', color: colors.success },
  cerca: { icono: 'flag', color: colors.secondary },
};

/** Rachas vivas y números redondos de un jugador. Sin nada que contar, no sale. */
export function RachasEHitos({ rachas, hitos }: { rachas: Racha[]; hitos: Hito[] }) {
  if (rachas.length === 0 && hitos.length === 0) return null;
  const deTotales = hitos.some((h) => h.tipo !== 'record');

  return (
    <View style={styles.tarjeta}>
      <Text style={styles.titulo}>
        {hitos.length === 0
          ? rachas.length === 1
            ? 'Racha'
            : 'Rachas'
          : rachas.length === 0
            ? 'Hitos'
            : 'Rachas e hitos'}
      </Text>
      {rachas.map((r) => (
        <Fila
          key={r.categoria}
          icono="flame"
          color={colors.primary}
          texto={r.texto}
          detalle={[
            `Desde el ${formatDayMonth(r.desde)}`,
            r.media && `${r.media.valor.toFixed(1).replace('.', ',')} ${r.media.unidad} de media`,
          ]
            .filter(Boolean)
            .join(' · ')}
        />
      ))}
      {hitos.map((h) => (
        <Fila
          key={h.texto}
          {...ICONO_HITO[h.tipo]}
          texto={h.texto}
          detalle={
            h.date
              ? [
                  `El ${formatDayMonth(h.date)}`,
                  h.opponentAbbreviation && `contra ${h.opponentAbbreviation}`,
                ]
                  .filter(Boolean)
                  .join(' ')
              : h.detalle
          }
          gameId={h.gameId}
        />
      ))}
      {deTotales && <Text style={styles.nota}>Los totales son de liga regular.</Text>}
    </View>
  );
}

function Fila({
  icono,
  color,
  texto,
  detalle,
  gameId,
}: {
  icono: Icono;
  color: string;
  texto: string;
  detalle?: string;
  /** El partido en que pasó, si se puede abrir. */
  gameId?: string;
}) {
  return (
    <Pressable
      disabled={!gameId}
      onPress={() => gameId && router.push({ pathname: '/game/[id]', params: { id: gameId } })}
      accessibilityRole={gameId ? 'button' : 'text'}
      style={({ pressed }) => [styles.fila, pressed && styles.filaPressed]}
    >
      <Ionicons name={icono} size={20} color={color} style={styles.icono} />
      <View style={styles.textos}>
        <Text style={styles.texto}>{texto}</Text>
        {detalle && <Text style={styles.detalle}>{detalle}</Text>}
      </View>
      {gameId && <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tarjeta: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    padding: spacing.lg,
    marginTop: spacing.md,
  },
  titulo: { ...type.teamName, marginBottom: spacing.xs },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  filaPressed: { opacity: 0.6 },
  icono: { width: 20, textAlign: 'center' },
  textos: { flex: 1 },
  texto: { ...type.body, fontFamily: fontFamily.medium },
  detalle: {
    ...type.caption,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
  },
  nota: {
    ...type.caption,
    fontSize: 12,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
});
