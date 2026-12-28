import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import {
  AppText,
  TextInput,
  Button,
  Card,
  StatusBanner,
  colors,
  radius,
  spacing,
  touchTarget,
} from '@/ui';
import { AUTH_CALLBACK_PATH, RESET_PASSWORD_PATH } from '../../contracts/account/index.ts';
import { toAuthFailure, type AuthFailure } from './authMachine.ts';
import { checkNewPassword, resolveAuthCallback, resolveResetStage } from './authLinkFlow.ts';
import { getAuthLinksRuntime } from './authLinksRuntime.ts';
import { getAccountRuntime } from './runtime.ts';
import { clearLinkFromAddressBar, useIncomingLinkParams } from './useIncomingLink.ts';
import { t } from '../../i18n/translate';

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, backgroundColor: colors.surface }}>
      <View
        style={{
          width: '100%',
          maxWidth: 480,
          alignSelf: 'center',
          padding: spacing.page,
          paddingVertical: spacing.lg,
        }}
      >
        <Card style={{ gap: spacing.md }}>
          <AppText variant="headlineMd" accessibilityRole="header">
            {title}
          </AppText>
          {children}
        </Card>
      </View>
    </ScrollView>
  );
}

function Field(props: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  kind: 'email' | 'new-password';
}) {
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const secret = props.kind === 'new-password';
  return (
    <View style={{ gap: 6 }}>
      <AppText variant="labelMd" tone="muted">
        {props.label}
      </AppText>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <TextInput
          accessibilityLabel={props.label}
          value={props.value}
          onChangeText={props.onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry={secret && !visible}
          keyboardType={secret ? 'default' : 'email-address'}
          textContentType={secret ? 'newPassword' : 'emailAddress'}
          autoComplete={secret ? 'new-password' : 'email'}
          placeholder={secret ? t('Mínimo 8 caracteres') : t('tu@email.com')}
          placeholderTextColor={colors.muted}
          style={{
            flex: 1,
            minHeight: 48,
            borderWidth: 1,
            borderColor: focused ? colors.ink : colors.controlBorder,
            borderRadius: radius.md,
            paddingHorizontal: spacing.md,
            paddingRight: secret ? 44 : spacing.md,
            backgroundColor: colors.card,
            color: colors.ink,
            fontSize: 15,
          }}
        />
        {secret && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={visible ? t('Ocultar contraseña') : t('Mostrar contraseña')}
            onPress={() => setVisible((value) => !value)}
            style={{
              width: touchTarget,
              height: touchTarget,
              marginLeft: -44,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons
              name={visible ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color={colors.muted}
            />
          </Pressable>
        )}
      </View>
    </View>
  );
}

function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ minHeight: touchTarget, alignItems: 'center', justifyContent: 'center' }}
    >
      <AppText variant="labelMd" tone="muted" style={{ textDecorationLine: 'underline' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function Verifying() {
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
    >
      <ActivityIndicator color={colors.primary} />
      <AppText variant="bodyMd">{t('Comprobando el enlace…')}</AppText>
    </View>
  );
}

/** Runs an async effect once per mount, even under StrictMode, so a link is never used twice. */
function useOnce(run: () => void, ready: boolean) {
  const done = useRef(false);
  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    run();
  });
}

export function AuthCallbackScreen() {
  const router = useRouter();
  const params = useIncomingLinkParams(AUTH_CALLBACK_PATH);
  const [failure, setFailure] = useState<AuthFailure | null>(null);
  const [email, setEmail] = useState('');
  const [resend, setResend] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [resendError, setResendError] = useState<AuthFailure | null>(null);

  useOnce(() => {
    void resolveAuthCallback(params, {
      links: getAuthLinksRuntime().links,
      account: getAccountRuntime().account,
    }).then((outcome) => {
      clearLinkFromAddressBar();
      if (outcome.kind === 'redirect') router.replace(outcome.to);
      else setFailure(outcome.failure);
    });
  }, true);

  async function resendConfirmation() {
    setResend('sending');
    setResendError(null);
    try {
      await getAuthLinksRuntime().links.resendConfirmation(email);
      setResend('sent');
    } catch (error) {
      setResendError(toAuthFailure(error));
      setResend('idle');
    }
  }

  if (!failure) {
    return (
      <Shell title={t('Confirmando tu cuenta')}>
        <Verifying />
      </Shell>
    );
  }

  return (
    <Shell title={t('No hemos podido abrir el enlace')}>
      <StatusBanner tone="error" title={t('Enlace no disponible')} message={failure.message} />
      {resend === 'sent' ? (
        <StatusBanner
          tone="success"
          title={t('Revisa tu correo')}
          message={t('Si hay una cuenta pendiente con ese email, te hemos enviado un enlace nuevo.')}
        />
      ) : (
        <>
          <AppText variant="bodySm" tone="muted">
            {t('¿Querías confirmar tu cuenta? Escribe tu email y te enviamos otro enlace.')}
          </AppText>
          <Field label="Email" value={email} onChangeText={setEmail} kind="email" />
          {resendError && (
            <StatusBanner tone="error" title={t('No se ha enviado')} message={resendError.message} />
          )}
          <Button
            label={t('Reenviar confirmación')}
            onPress={() => void resendConfirmation()}
            loading={resend === 'sending'}
            disabled={resend === 'sending'}
            fullWidth
          />
        </>
      )}
      <TextLink
        label={t('He olvidado mi contraseña')}
        onPress={() => router.replace(RESET_PASSWORD_PATH)}
      />
      <TextLink label={t('Volver al inicio')} onPress={() => router.replace('/welcome')} />
    </Shell>
  );
}

type ResetView =
  | { stage: 'checking' }
  | { stage: 'request' }
  | { stage: 'sent'; demoUrl: string | null }
  | { stage: 'set-password' }
  | { stage: 'done' }
  | { stage: 'error'; failure: AuthFailure };

export function ResetPasswordScreen() {
  const router = useRouter();
  const params = useIncomingLinkParams(RESET_PASSWORD_PATH);
  const [view, setView] = useState<ResetView>({ stage: 'checking' });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<AuthFailure | null>(null);
  const paramsKey = JSON.stringify(params);
  const lastKey = useRef<string | null>(null);

  useEffect(() => {
    // Re-check when the route params change (e.g. opening the demo link from this screen).
    if (lastKey.current === paramsKey) return;
    lastKey.current = paramsKey;
    void resolveResetStage(params, getAuthLinksRuntime().links).then((stage) => {
      clearLinkFromAddressBar();
      setView(stage);
    });
  }, [params, paramsKey]);

  async function requestLink() {
    setBusy(true);
    setFormError(null);
    try {
      const runtime = getAuthLinksRuntime();
      await runtime.links.requestPasswordReset(email);
      setView({
        stage: 'sent',
        demoUrl: runtime.mode === 'fixture' ? (runtime.links.lastEmail()?.url ?? null) : null,
      });
    } catch (error) {
      setFormError(toAuthFailure(error));
    } finally {
      setBusy(false);
    }
  }

  async function savePassword() {
    const mismatch = checkNewPassword(password, confirm);
    if (mismatch) return setFormError(mismatch);
    setBusy(true);
    setFormError(null);
    try {
      await getAuthLinksRuntime().links.updatePassword(password);
      setPassword('');
      setConfirm('');
      setView({ stage: 'done' });
    } catch (error) {
      const failure = toAuthFailure(error);
      if (failure.code === 'LINK_EXPIRED') setView({ stage: 'error', failure });
      else setFormError(failure);
    } finally {
      setBusy(false);
    }
  }

  function askAgain() {
    setFormError(null);
    setView({ stage: 'request' });
  }

  switch (view.stage) {
    case 'checking':
      return (
        <Shell title={t('Recuperar contraseña')}>
          <Verifying />
        </Shell>
      );
    case 'request':
      return (
        <Shell title={t('Recuperar contraseña')}>
          <AppText variant="bodySm" tone="muted">
            {t('Escribe tu email y te enviaremos un enlace para crear una contraseña nueva.')}
          </AppText>
          <Field label="Email" value={email} onChangeText={setEmail} kind="email" />
          {formError && (
            <StatusBanner tone="error" title={t('No se ha enviado')} message={formError.message} />
          )}
          <Button
            label={t('Enviar enlace')}
            onPress={() => void requestLink()}
            loading={busy}
            disabled={busy}
            fullWidth
          />
          <TextLink label={t('Volver al inicio')} onPress={() => router.replace('/welcome')} />
        </Shell>
      );
    case 'sent':
      return (
        <Shell title={t('Revisa tu correo')}>
          <StatusBanner
            tone="success"
            title={t('Enlace enviado')}
            message={t('Si hay una cuenta con ese email, recibirás un enlace. Caduca en 1 hora y solo sirve una vez.')}
          />
          {view.demoUrl && (
            <Button
              label={t('Abrir enlace de prueba (modo demo)')}
              variant="secondary"
              onPress={() => router.replace(view.demoUrl as never)}
              fullWidth
            />
          )}
          <TextLink label={t('Volver al inicio')} onPress={() => router.replace('/welcome')} />
        </Shell>
      );
    case 'set-password':
      return (
        <Shell title={t('Nueva contraseña')}>
          <Field
            label={t('Nueva contraseña')}
            value={password}
            onChangeText={setPassword}
            kind="new-password"
          />
          <Field
            label={t('Repite la contraseña')}
            value={confirm}
            onChangeText={setConfirm}
            kind="new-password"
          />
          {formError && (
            <StatusBanner tone="error" title={t('No se ha guardado')} message={formError.message} />
          )}
          <Button
            label={t('Guardar contraseña')}
            onPress={() => void savePassword()}
            loading={busy}
            disabled={busy}
            fullWidth
          />
        </Shell>
      );
    case 'done':
      return (
        <Shell title={t('Contraseña actualizada')}>
          <StatusBanner
            tone="success"
            title={t('Listo')}
            message={t('Ya puedes iniciar sesión con tu nueva contraseña.')}
          />
          <Button label={t('Iniciar sesión')} onPress={() => router.replace('/welcome')} fullWidth />
        </Shell>
      );
    case 'error':
      return (
        <Shell title={t('Recuperar contraseña')}>
          <StatusBanner
            tone="error"
            title={t('Enlace no disponible')}
            message={view.failure.message}
            actionLabel={t('Pedir un enlace nuevo')}
            onAction={askAgain}
          />
          <TextLink label={t('Volver al inicio')} onPress={() => router.replace('/welcome')} />
        </Shell>
      );
  }
}
