// apps/mobile/src/constants/theme.ts
//
// Identidad "retransmisión": negro profundo, ámbar vivo, rojo de directo y
// cifras condensadas grandes. Única fuente de valores visuales de la app.
import type { TextStyle } from 'react-native';

export const colors = {
  background: '#090A0D',
  surface: '#15181E',
  surfaceLight: '#1E222A',

  border: '#262B34',
  borderStrong: '#363C47',

  // Primary (ámbar)
  primary: '#FF8C42',
  primaryDark: '#E0702A',
  primaryLight: '#FFB07A',

  // Secondary (azul acero)
  secondary: '#5A8FB8',

  // Texto
  text: '#F4F2ED',
  textSecondary: '#A9ADB6',
  textMuted: '#6E737D',

  // Semánticos
  success: '#4CC38A',
  warning: '#F2C14E',
  danger: '#FF4D5A',
  /** Rojo de "en directo": insignias, puntos y bordes de partidos en juego. */
  live: '#FF3B4A',

  // Fondos translúcidos de los semánticos (chips, avisos, filas marcadas)
  primaryTint: 'rgba(255, 140, 66, 0.14)',
  successTint: 'rgba(76, 195, 138, 0.16)',
  warningTint: 'rgba(242, 193, 78, 0.16)',
  dangerTint: 'rgba(255, 77, 90, 0.14)',
  liveTint: 'rgba(255, 59, 74, 0.14)',

  /** Velo bajo modales y hojas. */
  scrim: 'rgba(0, 0, 0, 0.6)',

  // Sombras
  shadow: 'rgba(0, 0, 0, 0.5)',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  full: 9999,
};

export const fontSize = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 17,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const fontWeight = {
  regular: '400' as const,
  medium: '500' as const,
  semibold: '600' as const,
  bold: '700' as const,
  heavy: '800' as const,
};

export const fontFamily = {
  // UI (text, labels, buttons)
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  heavy: 'Inter_800ExtraBold',

  // Titulares (en retirada: las pantallas rediseñadas usan condensed*)
  displayMedium: 'Sora_500Medium',
  displaySemibold: 'Sora_600SemiBold',
  displayBold: 'Sora_700Bold',

  // Marcadores, titulares y etiquetas de retransmisión
  condensedSemibold: 'BarlowCondensed_600SemiBold',
  condensedBold: 'BarlowCondensed_700Bold',
  condensedHeavy: 'BarlowCondensed_800ExtraBold',
};

/** Cifras de ancho fijo: el marcador no baila cuando cambian los puntos. */
const tabular: TextStyle['fontVariant'] = ['tabular-nums'];

/**
 * Estilos de texto con nombre. Las pantallas rediseñadas usan estos en vez
 * de combinar fontSize + fontFamily a mano.
 *
 * La condensada es solo para marcadores (resultados y horas de partido).
 * Todo lo demás va en Inter, en mayúsculas y minúsculas normales.
 */
export const type = {
  /** Resultado u hora de un partido. Lo único en condensada. */
  score: {
    fontFamily: fontFamily.condensedHeavy,
    fontSize: 38,
    lineHeight: 40,
    fontVariant: tabular,
    color: colors.text,
  },
  /** Título de pantalla: "Partidos". */
  screenTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.4,
    color: colors.text,
  },
  /** Cabecera de sección: "En vivo", "Finalizados". */
  sectionLabel: {
    fontFamily: fontFamily.semibold,
    fontSize: 17,
    lineHeight: 22,
    color: colors.text,
  },
  /** Nombre de equipo. */
  teamName: {
    fontFamily: fontFamily.semibold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.text,
  },
  /** Texto corto de apoyo: estado, cuarto, porcentajes, pestañas. */
  label: {
    fontFamily: fontFamily.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.textSecondary,
  },
  /** Cifra de una tabla o ficha (no un marcador): puntos, rebotes, balance. */
  stat: {
    fontFamily: fontFamily.semibold,
    fontSize: 15,
    lineHeight: 20,
    fontVariant: tabular,
    color: colors.text,
  },
  body: {
    fontFamily: fontFamily.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors.text,
  },
  caption: {
    fontFamily: fontFamily.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.textSecondary,
  },
} as const satisfies Record<string, TextStyle>;
