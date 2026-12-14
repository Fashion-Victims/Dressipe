import * as Linking from 'expo-linking';
import { useLocalSearchParams } from 'expo-router';
import { Platform } from 'react-native';
import { linkParamsFromUrl } from '../../contracts/account/index.ts';

/**
 * Link params for the current auth route: query params from the router plus the URL fragment,
 * where Supabase puts tokens. Native deep links only count when they point to this route.
 */
export function useIncomingLinkParams(path: string): Record<string, unknown> {
  const query = useLocalSearchParams();
  const nativeUrl = Linking.useLinkingURL();
  const raw =
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? window.location.href
      : nativeUrl && nativeUrl.includes(path)
        ? nativeUrl
        : null;
  return { ...query, ...linkParamsFromUrl(raw) };
}

/** Removes tokens from the browser address bar and history once the link has been read. */
export function clearLinkFromAddressBar() {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.history?.replaceState) {
    window.history.replaceState(null, '', window.location.pathname);
  }
}
