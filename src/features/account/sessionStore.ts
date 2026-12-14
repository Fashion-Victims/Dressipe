import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SessionStore } from './sessionStoreCore.ts';

export const asyncSessionStore: SessionStore = {
  getItem: (key) => AsyncStorage.getItem(key),
  setItem: (key, value) => AsyncStorage.setItem(key, value),
  removeItem: (key) => AsyncStorage.removeItem(key),
};
