// Outfit ids must be UUIDs: public.outfits.id and c_save_outfit(p_id) are `uuid`.
// Expo Go (Hermes) has no crypto.randomUUID, and the old fallback «outfit-<time>-<random>»
// was rejected by Supabase with «invalid input syntax for type uuid».

type CryptoLike = {
  randomUUID?: () => string;
  getRandomValues?: <T extends Uint8Array>(bytes: T) => T;
};

/** RFC 4122 version 4 UUID, with or without Web Crypto. */
export function createOutfitId(
  source: CryptoLike | undefined = globalThis.crypto as CryptoLike | undefined,
): string {
  if (source && typeof source.randomUUID === 'function') return source.randomUUID();
  const bytes = new Uint8Array(16);
  if (source && typeof source.getRandomValues === 'function') {
    source.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}
