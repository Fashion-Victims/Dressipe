export type SessionStore = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

/** Publishes committed auth changes before sign-in/logout resolves. */
export function observeSessionStore(store: SessionStore) {
  const listeners = new Set<(key: string, value: string | null) => void>();
  return {
    getItem: (key: string) => store.getItem(key),
    async setItem(key: string, value: string) {
      await store.setItem(key, value);
      for (const listener of listeners) listener(key, value);
    },
    async removeItem(key: string) {
      await store.removeItem(key);
      for (const listener of listeners) listener(key, null);
    },
    subscribe(listener: (key: string, value: string | null) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export function createMemorySessionStore(): SessionStore {
  const data = new Map<string, string>();
  return {
    async getItem(key) {
      return data.get(key) ?? null;
    },
    async setItem(key, value) {
      data.set(key, value);
    },
    async removeItem(key) {
      data.delete(key);
    },
  };
}
