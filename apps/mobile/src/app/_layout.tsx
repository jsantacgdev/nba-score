import { useFonts } from 'expo-font';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from '@expo-google-fonts/inter';
import { Sora_500Medium, Sora_600SemiBold, Sora_700Bold } from '@expo-google-fonts/sora';
import {
  BarlowCondensed_600SemiBold,
  BarlowCondensed_700Bold,
  BarlowCondensed_800ExtraBold,
} from '@expo-google-fonts/barlow-condensed';

import { useEffect } from 'react';
import { router, Stack } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';
import { AppState, View } from 'react-native';
import { queryClient } from '@/lib/queryClient';
import { destinoDelAviso } from '@/lib/destinoDelAviso';
import { useSyncPushRegistration } from '@/hooks/useNotifications';
import { actualizarWidget } from '@/widget';
import { colors, fontFamily } from '@/constants/theme';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Las pestañas quedan siempre debajo. Al abrir la app desde una
// notificación o un enlace, "atrás" vuelve a ellas en vez de cerrar la app.
export const unstable_settings = {
  anchor: '(tabs)',
};

/** Registra el móvil para los avisos; va dentro del QueryClientProvider. */
function SincronizarAvisos() {
  useSyncPushRegistration();
  return null;
}

export default function RootLayout() {
  // El hook también recoge la notificación que arrancó la app desde cero,
  // que un listener puesto después del arranque se pierde
  const respuestaAviso = Notifications.useLastNotificationResponse();

  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    Sora_500Medium,
    Sora_600SemiBold,
    Sora_700Bold,
    BarlowCondensed_600SemiBold,
    BarlowCondensed_700Bold,
    BarlowCondensed_800ExtraBold,
  });

  useEffect(() => {
    void actualizarWidget();
    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') void actualizarWidget();
    });
    return () => suscripcion.remove();
  }, []);

  useEffect(() => {
    // Hasta que no hay fuentes no está montado el Stack al que navegar
    if (!fontsLoaded || !respuestaAviso) return;
    if (respuestaAviso.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;

    const destino = destinoDelAviso(respuestaAviso.notification.request.content.data);
    Notifications.clearLastNotificationResponse();
    if (destino) router.push(destino);
  }, [respuestaAviso, fontsLoaded]);

  if (!fontsLoaded) {
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <SincronizarAvisos />
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: colors.background },
              headerTintColor: colors.text,
              headerTitleStyle: { fontFamily: fontFamily.semibold, fontSize: 17 },
              headerShadowVisible: false,
              contentStyle: { backgroundColor: colors.background },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false, presentation: 'card' }} />
            <Stack.Screen
              name="search"
              options={{
                presentation: 'modal',
                headerShown: false,
                animation: 'slide_from_bottom',
              }}
            />
            <Stack.Screen
              name="draft"
              options={{
                presentation: 'modal',
                headerShown: false,
                animation: 'slide_from_bottom',
              }}
            />
            <Stack.Screen
              name="deal/[id]"
              options={{
                presentation: 'modal',
                headerShown: false,
                animation: 'slide_from_bottom',
              }}
            />
            {/* Favoritos no es pestaña: con expo-router 58 una pestaña oculta
                con href: null redirige a la primera y no se podía abrir */}
            <Stack.Screen name="favorites" options={{ title: '' }} />
            <Stack.Screen name="resumen" options={{ title: '' }} />
            <Stack.Screen
              name="compare/[ids]"
              options={{
                title: 'Comparativa',
                presentation: 'card',
              }}
            />
            <Stack.Screen
              name="compare/select-opponent"
              options={{
                headerShown: false,
                presentation: 'modal',
                animation: 'slide_from_bottom',
              }}
            />
          </Stack>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
