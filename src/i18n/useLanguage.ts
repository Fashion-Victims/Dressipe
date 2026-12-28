import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  getLanguage,
  isLanguage,
  setLanguage,
  subscribeLanguage,
  translateTo,
  type Language,
} from './translate';

const STORAGE_KEY = 'dressipe:language';

/** First run: language of the build (tests), else of the device; anything but Spanish is English. */
function defaultLanguage(): Language {
  const fromBuild = process.env.EXPO_PUBLIC_DEFAULT_LANGUAGE;
  if (isLanguage(fromBuild)) return fromBuild;
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase().startsWith('es') ? 'es' : 'en';
  } catch {
    return 'es';
  }
}

export function useLanguage(): Language {
  return useSyncExternalStore(subscribeLanguage, getLanguage, getLanguage);
}

/** `t` for the layouts, which stay mounted when the language changes. */
export function useT() {
  const language = useLanguage();
  return (text: string) => translateTo(language, text);
}

/** Restores the saved language before the first screen is shown. */
export function useLanguageReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .catch(() => null)
      .then((saved) => {
        if (!active) return;
        setLanguage(isLanguage(saved) ? saved : defaultLanguage());
        setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);
  return ready;
}

/** The choice is kept on this device only. */
export function changeLanguage(next: Language): void {
  setLanguage(next);
  AsyncStorage.setItem(STORAGE_KEY, next).catch(() => undefined);
}
