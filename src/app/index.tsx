import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { colors } from '@/ui';
import { resolveStartRoute, type StartRoute } from '@/features/account/authLinkFlow';
import { getAccountRuntime } from '@/features/account/runtime';
import { t } from '../i18n/translate';

// Entry point (US-01.3): restores the session and sends the user to Today, onboarding or welcome.
export default function Index() {
  const [to, setTo] = useState<StartRoute | null>(null);

  useEffect(() => {
    let active = true;
    void resolveStartRoute(getAccountRuntime().account).then((route) => {
      if (active) setTo(route);
    });
    return () => {
      active = false;
    };
  }, []);

  if (to) return <Redirect href={to} />;
  return (
    <View
      accessibilityLabel={t('Cargando')}
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surface,
      }}
    >
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}
