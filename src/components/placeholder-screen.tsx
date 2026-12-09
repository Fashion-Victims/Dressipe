import { Link, type Href } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

type PlaceholderLink = {
  label: string;
  href: Href;
};

type PlaceholderScreenProps = {
  /** Screen number from the Figma / user stories (1–16). */
  number: number;
  title: string;
  story: string;
  links?: PlaceholderLink[];
};

/**
 * Temporary screen used until each user story implements its real UI.
 * Delete the import from a route file when you start working on it.
 */
export function PlaceholderScreen({ number, title, story, links = [] }: PlaceholderScreenProps) {
  return (
    <ScrollView
      className="flex-1 bg-white"
      contentContainerClassName="flex-grow justify-center p-6"
    >
      <View className="items-center gap-2">
        <Text className="text-sm font-semibold uppercase tracking-widest text-sky-600">
          Pantalla {number} · {story}
        </Text>
        <Text className="text-center text-3xl font-bold text-slate-900">{title}</Text>
        <Text className="text-center text-base text-slate-500">Placeholder</Text>
      </View>

      {links.length > 0 && (
        <View className="mt-8 gap-3">
          {links.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              className="rounded-2xl bg-sky-100 px-5 py-4 text-center text-base font-semibold text-sky-900"
            >
              {link.label}
            </Link>
          ))}
        </View>
      )}
    </ScrollView>
  );
}
