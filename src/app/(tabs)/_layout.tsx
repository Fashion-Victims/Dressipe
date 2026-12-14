import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable } from 'react-native';

type IconName = ComponentProps<typeof Ionicons>['name'];

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'today', title: 'Hoy', icon: 'sunny-outline' },
  { name: 'wardrobe', title: 'Armario', icon: 'shirt-outline' },
  { name: 'what-to-wear', title: '¿Qué me pongo?', icon: 'sparkles-outline' },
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

export default function TabLayout() {
  return (
    <Tabs screenOptions={{ headerRight: () => <ProfileButton /> }}>
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ color, size }) => (
              <Ionicons name={tab.icon} size={size} color={color as string} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
