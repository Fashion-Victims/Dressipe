/**
 * App language. Spanish texts are written in the code and are the key of the English dictionary:
 * `t('Volver')`. A text without translation is shown in Spanish. No React here, so models and
 * tests can use it.
 */
import { en, enWords } from './en.ts';

export type Language = 'es' | 'en';
export const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'es', label: 'Español' },
  { value: 'en', label: 'English' },
];

let current: Language = 'es';
const listeners = new Set<() => void>();

export function getLanguage(): Language {
  return current;
}

export function isLanguage(value: unknown): value is Language {
  return value === 'es' || value === 'en';
}

export function setLanguage(next: Language): void {
  if (next === current) return;
  current = next;
  listeners.forEach((listener) => listener());
}

export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Locale for dates and numbers. */
export function dateLocale(): string {
  return current === 'en' ? 'en-GB' : 'es-ES';
}

type Values = Record<string, string | number>;

/** Translates a Spanish text. `{name}` placeholders are replaced with `values`. */
export function t(text: string, values?: Values): string {
  return translateTo(current, text, values);
}

export function translateTo(language: Language, text: string, values?: Values): string {
  const translated = language === 'en' && Object.hasOwn(en, text) ? en[text] : text;
  if (!values) return translated;
  return translated.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.hasOwn(values, key) ? String(values[key]) : match,
  );
}

/**
 * Translates one word of the data (colour, season, style, occasion, category), which is stored in
 * Spanish. Keeps the first letter as it was; an unknown word is shown as stored.
 */
export function tWord(value: string): string {
  if (current === 'es') return value;
  const key = value.trim().toLocaleLowerCase('es');
  if (!Object.hasOwn(enWords, key)) return t(value);
  const word = enWords[key];
  const first = value.trim().charAt(0);
  return first === first.toLocaleLowerCase('es') ? word : word.charAt(0).toUpperCase() + word.slice(1);
}
