import '@/global.css';

import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { DomainSessionProvider } from '../integration/DomainSessionProvider';
import { latoFonts } from '../ui/fonts';
import { fonts } from '../ui/theme';
import { LanguageScreen } from '../i18n/LanguageScreen';
import { useLanguageReady, useT } from '../i18n/useLanguage';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(latoFonts);
  // If Lato cannot be loaded the app still opens, with the system font.
  const languageReady = useLanguageReady();
  const t = useT();
  const ready = languageReady && (fontsLoaded || fontError !== null);
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);
  if (!ready) return null;

  return (
    <DomainSessionProvider>
      <StatusBar style="dark" />
      <Stack
        // The tabs stay mounted (each tab does the same with its own screen).
        screenLayout={({ route, children }) =>
          route.name === '(tabs)' ? <>{children}</> : <LanguageScreen>{children}</LanguageScreen>
        }
        screenOptions={{
          headerBackButtonDisplayMode: 'minimal',
          headerTitleStyle: { fontFamily: fonts.bold, fontWeight: 'normal' },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding/style" options={{ headerShown: false, title: t('Tu estilo') }} />
        <Stack.Screen name="onboarding/body-photo" options={{ headerShown: false, title: t('Foto de cuerpo') }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="garments/new" options={{ title: t('Añadir prenda') }} />
        <Stack.Screen name="garments/[id]/tags" options={{ title: t('Etiquetas') }} />
        <Stack.Screen name="garments/[id]/index" options={{ title: t('Prenda') }} />
        <Stack.Screen name="outfits/suggestions" options={{ title: t('Propuestas') }} />
        <Stack.Screen name="outfits/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="tryon/[id]" options={{ headerShown: false, title: t('Probar') }} />
        <Stack.Screen name="your-version/[id]" options={{ headerShown: false, title: t('Tu versión') }} />
        <Stack.Screen name="profile" options={{ headerShown: false, title: t('Perfil') }} />
      </Stack>
    </DomainSessionProvider>
  );
}
