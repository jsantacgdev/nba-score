import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';
import { lineaResumida } from '@/lib/noche';
import { colors, fontFamily, spacing, type } from '@/constants/theme';
import type { Actuacion } from '@/types/domain';

/** Lo que hizo un jugador en un partido: su línea, contra quién y cómo quedaron. */
export function ActuacionRow({
  actuacion,
  cuando,
}: {
  actuacion: Actuacion;
  /** Se pone ante el resultado: "Anoche". */
  cuando?: string;
}) {
  const nombre = `${actuacion.firstName} ${actuacion.lastName}`;
  const linea = lineaResumida(actuacion);
  const conFecha = (resultado: string) => [cuando, resultado].filter(Boolean).join(' · ');

  return (
    <Pressable
      onPress={() =>
        router.push({ pathname: '/player/[id]', params: { id: actuacion.playerId } })
      }
      accessibilityRole="button"
      accessibilityLabel={`${nombre}: ${linea}. ${conFecha(resultadoDe(actuacion))}`}
      style={({ pressed }) => [styles.fila, pressed && styles.filaPressed]}
    >
      <PlayerAvatar
        photoUrl={actuacion.photoUrl}
        initials={`${actuacion.firstName[0] ?? ''}${actuacion.lastName[0] ?? ''}`}
        size={44}
      />
      <View style={styles.textos}>
        <Text style={styles.nombre} numberOfLines={1}>
          {nombre}
        </Text>
        <Text style={styles.linea} numberOfLines={1}>
          {linea}
        </Text>
        <Text style={styles.resultado} numberOfLines={1}>
          {conFecha(resultadoCorto(actuacion))}
        </Text>
      </View>
      <View style={styles.valoracion}>
        <Text style={styles.valor}>{actuacion.gameScore.toFixed(1)}</Text>
        <Text style={styles.valorEtiqueta}>VAL</Text>
      </View>
    </Pressable>
  );
}

/** El partido desde el lado de su equipo, con sus puntos delante. */
function desdeSuEquipo({ teamId, partido }: Actuacion) {
  const esLocal = partido.homeTeam.id === teamId;
  const propios = esLocal ? partido.scoreHome : partido.scoreAway;
  const ajenos = esLocal ? partido.scoreAway : partido.scoreHome;
  return {
    rival: esLocal ? partido.awayTeam : partido.homeTeam,
    gano: propios > ajenos,
    marcador: `${propios}-${ajenos}`,
  };
}

/** "Ganó 129-123 a Heat" */
export function resultadoDe(actuacion: Actuacion): string {
  const { rival, gano, marcador } = desdeSuEquipo(actuacion);
  return gano ? `Ganó ${marcador} a ${rival.name}` : `Perdió ${marcador} con ${rival.name}`;
}

/** "V 129-123 a MIA": en una fila de un móvil pequeño no cabe más. */
function resultadoCorto(actuacion: Actuacion): string {
  const { rival, gano, marcador } = desdeSuEquipo(actuacion);
  return gano ? `V ${marcador} a ${rival.abbreviation}` : `D ${marcador} con ${rival.abbreviation}`;
}

const styles = StyleSheet.create({
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  filaPressed: { opacity: 0.6 },
  textos: { flex: 1, minWidth: 0 },
  nombre: { ...type.teamName },
  linea: { ...type.stat, fontSize: 14, color: colors.textSecondary },
  resultado: {
    ...type.caption,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
  },
  valoracion: { alignItems: 'flex-end', minWidth: 38 },
  valor: { ...type.stat },
  valorEtiqueta: { ...type.label, fontSize: 11, lineHeight: 14, color: colors.textMuted },
});
