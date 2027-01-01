import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { colors, fontFamily, fontSize } from '@/constants/theme';
import type { MediasPlayer, PlayerSplits } from '@/types/domain';

const COLUMNAS = [
  { clave: 'gamesPlayed', etiqueta: 'PJ', ancho: 44, tipo: 'entero' },
  { clave: 'minutes', etiqueta: 'MIN', ancho: 44, tipo: 'media' },
  { clave: 'points', etiqueta: 'PTS', ancho: 44, tipo: 'media' },
  { clave: 'rebounds', etiqueta: 'REB', ancho: 44, tipo: 'media' },
  { clave: 'assists', etiqueta: 'AST', ancho: 44, tipo: 'media' },
  { clave: 'steals', etiqueta: 'ROB', ancho: 44, tipo: 'media' },
  { clave: 'blocks', etiqueta: 'TAP', ancho: 44, tipo: 'media' },
  { clave: 'turnovers', etiqueta: 'PÉR', ancho: 44, tipo: 'media' },
  { clave: 'fieldGoalPct', etiqueta: 'TC%', ancho: 52, tipo: 'porcentaje' },
  { clave: 'threePointPct', etiqueta: 'T3%', ancho: 52, tipo: 'porcentaje' },
  { clave: 'freeThrowPct', etiqueta: 'TL%', ancho: 52, tipo: 'porcentaje' },
] as const;

type Columna = (typeof COLUMNAS)[number];

type Fila = {
  id: string;
  nombre: string;
  medias: MediasPlayer;
  equipo?: { id: string; logoUrl?: string };
};

type Bloque = { titulo: string; filas: Fila[] };

function celda(medias: MediasPlayer, { clave, tipo }: Columna): string {
  const valor = medias[clave];
  if (valor === null) return '—';
  if (tipo === 'entero') return String(valor);
  return (tipo === 'porcentaje' ? valor * 100 : valor).toFixed(1);
}

function bloquesDe({ total, casa, fuera, ultimos, rivales }: PlayerSplits): Bloque[] {
  const situaciones = [
    { id: 'total', nombre: 'Total', medias: total },
    { id: 'casa', nombre: 'En casa', medias: casa },
    { id: 'fuera', nombre: 'Fuera', medias: fuera },
    { id: 'ultimos', nombre: 'Últimos 10', medias: ultimos },
  ].flatMap(({ medias, ...resto }) => (medias ? [{ ...resto, medias }] : []));

  return [
    { titulo: 'MEDIAS', filas: situaciones },
    {
      titulo: 'RIVAL',
      filas: rivales.map((r) => ({
        id: r.teamId,
        nombre: r.abbreviation,
        medias: r.medias,
        equipo: { id: r.teamId, logoUrl: r.logoUrl },
      })),
    },
  ].filter((b) => b.filas.length > 0);
}

export function Desglose({ splits }: { splits: PlayerSplits }) {
  const bloques = bloquesDe(splits);

  return (
    <View style={styles.tabla}>
      <View style={styles.fijo}>
        {bloques.map((b, i) => (
          <View key={b.titulo}>
            <View style={[styles.cabecera, i > 0 && styles.cabeceraSiguiente]}>
              <Text style={styles.cabeceraTexto}>{b.titulo}</Text>
            </View>
            {b.filas.map((f) => (
              <Pressable
                key={f.id}
                disabled={!f.equipo}
                onPress={() =>
                  f.equipo && router.push({ pathname: '/team/[id]', params: { id: f.equipo.id } })
                }
                accessibilityRole={f.equipo ? 'button' : 'text'}
                style={({ pressed }) => [
                  styles.fila,
                  styles.filaFija,
                  pressed && styles.filaPulsada,
                ]}
              >
                {f.equipo && (
                  <TeamLogo logoUrl={f.equipo.logoUrl} abbreviation={f.nombre} size={20} />
                )}
                <Text style={styles.nombre} numberOfLines={1}>
                  {f.nombre}
                </Text>
              </Pressable>
            ))}
          </View>
        ))}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View>
          {bloques.map((b, i) => (
            <View key={b.titulo}>
              <View style={[styles.cabecera, i > 0 && styles.cabeceraSiguiente]}>
                {COLUMNAS.map((c) => (
                  <Text
                    key={c.clave}
                    style={[styles.cabeceraTexto, styles.celda, { width: c.ancho }]}
                  >
                    {c.etiqueta}
                  </Text>
                ))}
              </View>
              {b.filas.map((f) => (
                <View key={f.id} style={styles.fila}>
                  {COLUMNAS.map((c) => (
                    <Text key={c.clave} style={[styles.valor, styles.celda, { width: c.ancho }]}>
                      {celda(f.medias, c)}
                    </Text>
                  ))}
                </View>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  tabla: { flexDirection: 'row' },
  fijo: {
    width: 96,
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 32,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  cabeceraSiguiente: { height: 52, paddingTop: 20 },
  cabeceraTexto: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.bold,
    letterSpacing: 0.5,
  },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 40,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  filaFija: { gap: 6 },
  filaPulsada: { backgroundColor: colors.surface },
  nombre: {
    flexShrink: 1,
    color: colors.text,
    fontSize: fontSize.sm,
    fontFamily: fontFamily.semibold,
  },
  celda: { textAlign: 'center' },
  valor: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontFamily: fontFamily.semibold,
  },
});
