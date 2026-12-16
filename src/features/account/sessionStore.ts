import AsyncStorage from '@react-native-async-storage/async-storage';
import { observeSessionStore } from './sessionStoreCore.ts';

export const asyncSessionStore = observeSessionStore({
  getItem: (key) => AsyncStorage.getItem(key),
  setItem: (key, value) => AsyncStorage.setItem(key, value),
  removeItem: (key) => AsyncStorage.removeItem(key),
});
