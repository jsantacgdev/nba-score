import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, View } from 'react-native';
import { AvisoActualizacion } from '@/components/ui/AvisoActualizacion';
import { colors, spacing, type } from '@/constants/theme';

const ALTO_BARRA = 62;

export default function TabsLayout() {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.pantalla}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarStyle: {
            backgroundColor: colors.background,
            borderTopColor: colors.border,
            borderTopWidth: StyleSheet.hairlineWidth,
            height: ALTO_BARRA + insets.bottom,
            paddingBottom: insets.bottom + 6,
            paddingTop: 8,
          },
          tabBarLabelStyle: {
            ...type.label,
            fontSize: 11,
            lineHeight: 14,
          },
        }}
      >
        <Tabs.Screen
          name="games"
          options={{
            title: 'Partidos',
            tabBarIcon: ({ color, size }) => <Ionicons name="basketball" size={size} color={color as string} />,
          }}
        />
        <Tabs.Screen
          name="teams"
          options={{
            title: 'Equipos',
            tabBarIcon: ({ color, size }) => <Ionicons name="people" size={size} color={color as string} />,
          }}
        />
        <Tabs.Screen
          name="leaders"
          options={{
            title: 'Líderes',
            tabBarIcon: ({ color, size }) => <Ionicons name="stats-chart" size={size} color={color as string} />,
          }}
        />
        <Tabs.Screen
          name="standings"
          options={{
            title: 'Clasificación',
            // Entero se corta en pantallas de 360dp
            tabBarLabel: 'Clasif.',
            tabBarAccessibilityLabel: 'Clasificación',
            tabBarIcon: ({ color, size }) => <Ionicons name="trophy" size={size} color={color as string} />,
          }}
        />
        <Tabs.Screen
          name="news"
          options={{
            title: 'Novedades',
            tabBarIcon: ({ color, size }) => <Ionicons name="newspaper" size={size} color={color as string} />,
          }}
        />
        <Tabs.Screen
          name="index"
          options={{
            href: null,
          }}
        />
      </Tabs>
      <AvisoActualizacion bottom={ALTO_BARRA + insets.bottom + spacing.sm} />
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1 },
});
