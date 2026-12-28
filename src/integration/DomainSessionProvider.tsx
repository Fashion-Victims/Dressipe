import { Fragment, useEffect, useState, type PropsWithChildren } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import type { Session } from '../contracts/account/index.ts';
import { SESSION_KEY } from '../features/account/api.ts';
import { getAccountRuntime } from '../features/account/runtime.ts';
import { asyncSessionStore } from '../features/account/sessionStore.ts';
import { configureWardrobeSession } from '../features/wardrobe/runtime.ts';
import { configureDomainD } from '../features/lookbook/runtime.ts';
import { createLiveDomains, storedDomainSession } from './liveDomains.ts';
import { Text } from '../ui/Text';
import { t } from '../i18n/translate';

function LiveSessionProvider({ children }: PropsWithChildren) {
  const [identity, setIdentity] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    let revision = 0;
    const clear = () => {
      configureWardrobeSession();
      configureDomainD(undefined);
    };
    const apply = (session: Session | null) => {
      if (!active) return;
      if (session) {
        const bridge = createLiveDomains({
          url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
          publishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
          session,
          account: getAccountRuntime().account,
        });
        configureWardrobeSession(bridge.session, bridge.fetcher);
        configureDomainD(bridge.runtime);
      } else clear();
      setFailed(false);
      setIdentity(session?.userId ?? 'signed-out');
    };
    const unsubscribe = asyncSessionStore.subscribe((key, raw) => {
      if (key !== SESSION_KEY) return;
      revision++;
      apply(storedDomainSession(raw));
    });
    const initialRevision = revision;
    void getAccountRuntime()
      .account.getSession()
      .then((session) => {
        if (revision === initialRevision) apply(session);
      })
      .catch(() => {
        if (active && revision === initialRevision) {
          clear();
          setFailed(true);
        }
      });
    return () => {
      active = false;
      unsubscribe();
      clear();
    };
  }, [attempt]);
  if (failed)
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
        <Text>{t('No hemos podido recuperar tu sesión.')}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setAttempt((n) => n + 1)}
          style={{ padding: 16 }}
        >
          <Text>{t('Reintentar')}</Text>
        </Pressable>
      </View>
    );
  if (identity === null)
    return <ActivityIndicator accessibilityLabel={t('Recuperando tu sesión')} style={{ flex: 1 }} />;
  return <Fragment key={identity}>{children}</Fragment>;
}

export function DomainSessionProvider({ children }: PropsWithChildren) {
  return process.env.EXPO_PUBLIC_ACCOUNT_MODE === 'live' ? (
    <LiveSessionProvider>{children}</LiveSessionProvider>
  ) : (
    <>{children}</>
  );
}
