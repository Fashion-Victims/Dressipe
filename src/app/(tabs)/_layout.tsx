import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable } from 'react-native';
import { fonts } from '../../ui/theme';
import { LanguageScreen } from '../../i18n/LanguageScreen';
import { t } from '../../i18n/translate';
import { useT } from '../../i18n/useLanguage';

type IconName = ComponentProps<typeof Ionicons>['name'];
type ScreenOptions = ComponentProps<typeof Tabs.Screen>['options'];

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'today', title: 'Hoy', icon: 'sunny-outline' },
  { name: 'wardrobe', title: 'Armario', icon: 'shirt-outline' },
  // Etiqueta corta: «¿Qué me pongo?» se cortaba en la barra de pestañas.
  { name: 'what-to-wear', title: 'Probador', icon: 'sparkles-outline' },
  { name: 'inspiration', title: 'Inspiración', icon: 'images-outline' },
  { name: 'lookbook', title: 'Lookbook', icon: 'bookmark-outline' },
];

/** Pestañas con la cabecera de «Hoy» dentro de la pantalla (las cinco de la barra de abajo). */
const TAB_HEADER_SCREENS = ['today', 'wardrobe', 'what-to-wear', 'inspiration', 'lookbook'];

function ProfileButton() {
  return (
    <Link href="/profile" asChild>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Abrir perfil')} className="px-4">
        <Ionicons name="person-circle-outline" size={28} color="#0f172a" />
      </Pressable>
    </Link>
  );
}

function screenOptionsFor(tab: (typeof TABS)[number], title: string): ScreenOptions {
  const options: ScreenOptions = {
    title,
    tabBarLabel: title,
    tabBarIcon: ({ color, size }) => (
      <Ionicons name={tab.icon} size={size} color={color as string} />
    ),
  };
  if (TAB_HEADER_SCREENS.includes(tab.name)) {
    // Como en Stitch: sin barra superior; el texto pequeño, el título y el avatar del perfil
    // van dentro de la pantalla (Hoy, Armario, Probador, Inspiración y Lookbook).
    options.headerShown = false;
  }
  return options;
}

export default function TabLayout() {
  const translate = useT();
  return (
    <Tabs
      screenLayout={({ children }) => <LanguageScreen>{children}</LanguageScreen>}
      screenOptions={{
        headerRight: () => <ProfileButton />,
        // The default 28 px icon box leaves 10 px for the label and cuts the descenders of «Hoy».
        tabBarIconStyle: { height: 24 },
        tabBarLabelStyle: { fontFamily: fonts.regular, fontWeight: 'normal', lineHeight: 14 },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={screenOptionsFor(tab, translate(tab.title))} />
      ))}
    </Tabs>
  );
}
