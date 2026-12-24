import '@/global.css';

import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { DomainSessionProvider } from '../integration/DomainSessionProvider';
import { latoFonts } from '../ui/fonts';
import { fonts } from '../ui/theme';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(latoFonts);
  // If Lato cannot be loaded the app still opens, with the system font.
  const ready = fontsLoaded || fontError !== null;
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);
  if (!ready) return null;

  return (
    <DomainSessionProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerBackButtonDisplayMode: 'minimal',
          headerTitleStyle: { fontFamily: fonts.bold, fontWeight: 'normal' },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding/style" options={{ title: 'Tu estilo' }} />
        <Stack.Screen name="onboarding/body-photo" options={{ title: 'Foto de cuerpo' }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="garments/new" options={{ title: 'Añadir prenda' }} />
        <Stack.Screen name="garments/[id]/tags" options={{ title: 'Etiquetas' }} />
        <Stack.Screen name="garments/[id]/index" options={{ title: 'Prenda' }} />
        <Stack.Screen name="outfits/suggestions" options={{ title: 'Propuestas' }} />
        <Stack.Screen name="outfits/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="tryon/[id]" options={{ title: 'Probar' }} />
        <Stack.Screen name="your-version/[id]" options={{ title: 'Tu versión' }} />
        <Stack.Screen name="profile" options={{ title: 'Perfil' }} />
      </Stack>
    </DomainSessionProvider>
  );
}
