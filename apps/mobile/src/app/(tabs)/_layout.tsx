import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native';
import { colors, type } from '@/constants/theme';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: 62 + insets.bottom,
          paddingBottom: insets.bottom + 6,
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          ...type.label,
          // 11 px y poco tracking: "CLASIFICACIÓN" tiene que caber en un quinto de pantalla.
          fontSize: 11,
          lineHeight: 14,
          letterSpacing: 0.4,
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
      {/* Favoritos deja de ser pestaña: con 30 equipos aporta poco ahi, y
          su sitio es avisar de los partidos del equipo que sigues. La
          pantalla se conserva accesible por ruta. */}
      <Tabs.Screen name="favorites" options={{ href: null }} />
      <Tabs.Screen
        name="standings"
        options={{
          title: 'Clasificación',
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
  );
}
