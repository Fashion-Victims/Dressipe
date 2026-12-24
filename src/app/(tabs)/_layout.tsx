import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, Tabs, useRouter } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable } from 'react-native';

type IconName = ComponentProps<typeof Ionicons>['name'];
type ScreenOptions = ComponentProps<typeof Tabs.Screen>['options'];

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'today', title: 'Hoy', icon: 'sunny-outline' },
  { name: 'wardrobe', title: 'Armario', icon: 'shirt-outline' },
  // Etiqueta corta: «¿Qué me pongo?» se cortaba en la barra de pestañas.
  { name: 'what-to-wear', title: 'Me pongo', icon: 'sparkles-outline' },
  { name: 'inspiration', title: 'Inspiración', icon: 'images-outline' },
  { name: 'lookbook', title: 'Lookbook', icon: 'bookmark-outline' },
];

function ProfileButton() {
  return (
    <Link href="/profile" asChild>
      <Pressable accessibilityRole="button" accessibilityLabel="Abrir perfil" className="px-4">
        <Ionicons name="person-circle-outline" size={28} color="#0f172a" />
      </Pressable>
    </Link>
  );
}

function BackButton() {
  const router = useRouter();
  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/today');
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Volver"
      onPress={goBack}
      style={{ minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' }}
    >
      <Ionicons name="arrow-back" size={20} color="#0f172a" />
    </Pressable>
  );
}

function screenOptionsFor(tab: (typeof TABS)[number]): ScreenOptions {
  const options: ScreenOptions = {
    title: tab.title,
    tabBarLabel: tab.title,
    tabBarIcon: ({ color, size }) => (
      <Ionicons name={tab.icon} size={size} color={color as string} />
    ),
  };
  if (tab.name === 'today') {
    // Como en la maqueta: sin barra superior; saludo, «Hoy» y avatar van dentro de la pantalla.
    options.headerShown = false;
  }
  if (tab.name === 'what-to-wear') {
    // La maqueta no lleva «¿Qué me pongo?» arriba: flecha atrás + «Generador de looks».
    options.title = 'Generador de looks';
    options.headerLeft = () => <BackButton />;
  }
  return options;
}

export default function TabLayout() {
  return (
    <Tabs screenOptions={{ headerRight: () => <ProfileButton /> }}>
      {TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={screenOptionsFor(tab)} />
      ))}
    </Tabs>
  );
}
