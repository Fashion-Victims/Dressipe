// Photo bytes for uploads (body photo and avatar). On Expo Go `fetch(fileUri)` after
// expo-image-manipulator can answer «File not found», and those 14 bytes were stored as the
// photo. The upload now sends the JPEG bytes the image processing already returns in base64.
// Pure: no React Native imports, safe for `node --test`.

/** Removes a `data:image/...;base64,` prefix and whitespace. */
export function stripDataUrl(value: string): string {
  return (value.includes(',') ? value.slice(value.indexOf(',') + 1) : value).replace(/\s/g, '');
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Decodes base64 without `atob`, which older Hermes builds do not have. */
export function base64ToBytes(value: string): Uint8Array {
  const data = stripDataUrl(value).replace(/=+$/, '');
  if (/[^A-Za-z0-9+/]/.test(data) || data.length % 4 === 1) throw new Error('Invalid base64');
  const bytes = new Uint8Array(Math.floor((data.length * 3) / 4));
  let buffer = 0;
  let bits = 0;
  let index = 0;
  for (const char of data) {
    buffer = (buffer << 6) | ALPHABET.indexOf(char);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[index++] = (buffer >> bits) & 0xff;
    }
  }
  return bytes;
}

/** True for JPEG, PNG or WebP bytes: the formats a body photo or avatar may have. */
export function isImageBytes(bytes: Uint8Array): boolean {
  const starts = (...signature: number[]) => signature.every((byte, i) => bytes[i] === byte);
  if (bytes.length < 4) return false;
  if (starts(0xff, 0xd8, 0xff)) return true; // JPEG
  if (starts(0x89, 0x50, 0x4e, 0x47)) return true; // PNG
  // WebP: "RIFF" .... "WEBP"
  return (
    bytes.length >= 12 && starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[11] === 0x50
  );
}

/** Copies the bytes into a standalone ArrayBuffer, the body type React Native fetch uploads reliably. */
export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}
