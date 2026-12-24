import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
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
import { DISPLAY_NAME_MAX } from '../../contracts/account/index.ts';
import { destinationFor, type AuthResult } from './authMachine.ts';
import { demoCredentials } from './runtime.ts';
import { useAuth, type AuthMode } from './useAuth.ts';
import { t } from '../../i18n/translate';

const welcomeImages = {
  hero: require('../../../assets/account/welcome/hero-outfit.jpeg'),
  top: require('../../../assets/account/welcome/outfit-top.jpeg'),
  bottom: require('../../../assets/account/welcome/outfit-bottom.jpeg'),
};

const softShadow = {
  shadowColor: colors.ink,
  shadowOpacity: 0.08,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 8 },
  elevation: 3,
};

const CUTOUT = 56;
const CURVE = 24;

/** Concave corner: a surface-coloured square with a quarter circle removed at its top-left. */
function ConcaveCorner({ style }: { style: object }) {
  const ring = CURVE * 2;
  return (
    <View
      style={[{ position: 'absolute', width: CURVE, height: CURVE, overflow: 'hidden' }, style]}
    >
      <View
        style={{
          position: 'absolute',
          left: -(CURVE + ring),
          top: -(CURVE + ring),
          width: (CURVE + ring) * 2,
          height: (CURVE + ring) * 2,
          borderRadius: CURVE + ring,
          borderWidth: ring,
          borderColor: colors.surface,
        }}
      />
    </View>
  );
}

/** Soft inverted-corner cutout on the hero card holding the round hanger button. */
function CornerCutout() {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: 'absolute',
        right: 0,
        bottom: 0,
        width: CUTOUT,
        height: CUTOUT,
        backgroundColor: colors.surface,
        borderTopLeftRadius: radius.card,
        alignItems: 'flex-end',
        justifyContent: 'flex-end',
      }}
    >
      <ConcaveCorner style={{ top: -CURVE, right: 0 }} />
      <ConcaveCorner style={{ bottom: 0, left: -CURVE }} />
      <View
        style={{
          display: 'flex',
          width: 44,
          height: 44,
          flexShrink: 0,
          borderRadius: 22,
          backgroundColor: colors.ink,
          alignItems: 'center',
          justifyContent: 'center',
          ...softShadow,
        }}
      >
        <MaterialIcons name="checkroom" size={20} color={colors.card} />
      </View>
    </View>
  );
}

export function WelcomeScreen() {
  const router = useRouter();
  const auth = useAuth();
  const [formOpen, setFormOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>('signIn');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focused, setFocused] = useState<'name' | 'email' | 'password' | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const submitting = auth.status === 'submitting';
  const demoHint = demoCredentials();

  function openForm(next: AuthMode) {
    auth.reset();
    setConfirmation(null);
    setMode(next);
    setName('');
    setEmail('');
    setPassword('');
    setShowPassword(false);
    setFormOpen(true);
  }

  function goTo(result: AuthResult | null) {
    if (!result) return;
    setFormOpen(false);
    if (result.kind === 'confirmation') {
      setConfirmation(result.email);
      return;
    }
    setConfirmation(null);
    router.replace(destinationFor(result.onboarded));
  }

  async function submit() {
    const result = await auth.submit(
      mode,
      mode === 'signUp' ? { email, password, displayName: name } : { email, password },
    );
    goTo(result);
  }

  async function demo() {
    const result = await auth.demoLogin();
    if (result) router.replace(destinationFor(result.onboarded));
  }

  return (
    <>
      <ScrollView contentContainerStyle={{ flexGrow: 1, backgroundColor: colors.surface }}>
        <View
          style={{
            flexGrow: 1,
            width: '100%',
            maxWidth: 448,
            alignSelf: 'center',
            paddingHorizontal: spacing.page,
            paddingTop: spacing.xl,
            paddingBottom: spacing.lg,
            justifyContent: 'space-between',
            gap: spacing.lg,
          }}
        >
          <View
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: radius.full,
                  backgroundColor: colors.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <MaterialIcons name="checkroom" size={22} color={colors.ink} />
              </View>
              <AppText variant="headlineMd">Dressipe</AppText>
            </View>
          </View>

          <View
            accessibilityLabel={t('Collage de outfits de inspiración')}
            style={{ flexDirection: 'row', gap: spacing.bento, minHeight: 300 }}
          >
            <View style={{ flex: 7 }}>
              <View
                style={{
                  flex: 1,
                  borderRadius: radius.card,
                  overflow: 'hidden',
                  backgroundColor: colors.tint,
                }}
              >
                <Image
                  accessibilityLabel={t('Camisa de lino salvia con pantalón ancho color avena')}
                  source={welcomeImages.hero}
                  resizeMode="cover"
                  style={{ width: '100%', height: '100%' }}
                />
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={{
                    position: 'absolute',
                    top: '36%',
                    left: '48%',
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    backgroundColor: 'rgba(255,255,255,0.8)',
                    alignItems: 'center',
                    justifyContent: 'center',
                    ...softShadow,
                  }}
                >
                  <View
                    style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ink }}
                  />
                </View>
              </View>
              <CornerCutout />
            </View>
            <View style={{ flex: 5, gap: spacing.bento }}>
              <View
                style={{
                  flex: 1,
                  minHeight: 144,
                  borderRadius: radius.card,
                  overflow: 'hidden',
                  backgroundColor: colors.card,
                }}
              >
                <Image
                  accessibilityLabel={t('Cárdigan de punto crema con vaqueros rectos claros')}
                  source={welcomeImages.top}
                  resizeMode="cover"
                  style={{ width: '100%', height: '100%' }}
                />
              </View>
              <View
                style={{
                  flex: 1,
                  minHeight: 144,
                  borderRadius: radius.card,
                  overflow: 'hidden',
                  backgroundColor: colors.tint,
                }}
              >
                <Image
                  accessibilityLabel={t('Americana gris sobre camiseta blanca y chinos beige')}
                  source={welcomeImages.bottom}
                  resizeMode="cover"
                  style={{ width: '100%', height: '100%' }}
                />
              </View>
            </View>
          </View>

          <View style={{ gap: spacing.lg }}>
            <View style={{ gap: spacing.sm }}>
              <AppText variant="bodyMd" tone="muted">
                {t('Estilo diario, tranquilo y sostenible')}
              </AppText>
              <AppText variant="displayLgMobile" accessibilityRole="header">
                {t('Viste con lo que ya tienes')}
              </AppText>
            </View>
            <View style={{ gap: spacing.bento }}>
              <Button label={t('Crear cuenta')} onPress={() => openForm('signUp')} fullWidth />
              <Button
                label={t('Iniciar sesión')}
                variant="secondary"
                onPress={() => openForm('signIn')}
                fullWidth
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Probar la cuenta demo')}
                disabled={submitting}
                onPress={() => void demo()}
                style={{
                  alignSelf: 'center',
                  minHeight: touchTarget,
                  justifyContent: 'center',
                  paddingHorizontal: 12,
                }}
              >
                <AppText variant="labelMd" tone="muted" style={{ textDecorationLine: 'underline' }}>
                  {submitting ? t('Entrando…') : t('Probar la cuenta demo')}
                </AppText>
              </Pressable>
              {!formOpen && confirmation && (
                <StatusBanner
                  tone="success"
                  title={t('Revisa tu correo')}
                  message={
                    t('Hemos enviado un enlace de confirmación a ') +
                    confirmation +
                    t('. Ábrelo y vuelve a iniciar sesión.')
                  }
                />
              )}
              {!formOpen && auth.status === 'error' && auth.error && (
                <StatusBanner
                  tone="error"
                  title={t('No hemos podido entrar')}
                  message={auth.error.message}
                />
              )}
            </View>
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={formOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setFormOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{
            flex: 1,
            backgroundColor: 'rgba(30,42,43,0.35)',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <Card style={{ width: '100%', maxWidth: 420, alignSelf: 'center', gap: spacing.md }}>
            <AppText variant="headlineMd" accessibilityRole="header">
              {mode === 'signIn' ? t('Iniciar sesión') : t('Crear cuenta')}
            </AppText>
            <AppText variant="bodySm" tone="muted">
              {mode === 'signIn'
                ? t('Vuelve a tu armario y a tus combinaciones.')
                : t('Crea tu cuenta para guardar prendas y looks.')}
            </AppText>

            {mode === 'signUp' && (
              <View style={{ gap: 6 }}>
                <AppText variant="labelMd" tone="muted">
                  {t('Nombre')}
                </AppText>
                <TextInput
                  accessibilityLabel={t('Nombre')}
                  value={name}
                  onChangeText={setName}
                  onFocus={() => setFocused('name')}
                  onBlur={() => setFocused(null)}
                  autoCapitalize="words"
                  autoCorrect={false}
                  textContentType="givenName"
                  autoComplete="name"
                  maxLength={DISPLAY_NAME_MAX}
                  placeholder={t('¿Cómo quieres que te llamemos?')}
                  placeholderTextColor={colors.muted}
                  style={inputStyle(focused === 'name')}
                />
              </View>
            )}

            <View style={{ gap: 6 }}>
              <AppText variant="labelMd" tone="muted">
                Email
              </AppText>
              <TextInput
                accessibilityLabel="Email"
                value={email}
                onChangeText={setEmail}
                onFocus={() => setFocused('email')}
                onBlur={() => setFocused(null)}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="emailAddress"
                autoComplete="email"
                placeholder={t('tu@email.com')}
                placeholderTextColor={colors.muted}
                style={inputStyle(focused === 'email')}
              />
            </View>

            <View style={{ gap: 6 }}>
              <AppText variant="labelMd" tone="muted">
                {t('Contraseña')}
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <TextInput
                  accessibilityLabel={t('Contraseña')}
                  value={password}
                  onChangeText={setPassword}
                  onFocus={() => setFocused('password')}
                  onBlur={() => setFocused(null)}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  textContentType="password"
                  autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
                  placeholder={t('Mínimo 8 caracteres')}
                  placeholderTextColor={colors.muted}
                  style={[inputStyle(focused === 'password'), { flex: 1, paddingRight: 44 }]}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? t('Ocultar contraseña') : t('Mostrar contraseña')}
                  onPress={() => setShowPassword((value) => !value)}
                  style={{
                    width: touchTarget,
                    height: touchTarget,
                    marginLeft: -44,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color={colors.muted}
                  />
                </Pressable>
              </View>
            </View>

            {auth.status === 'error' && auth.error && (
              <StatusBanner
                tone="error"
                title={t('No hemos podido continuar')}
                message={auth.error.message}
              />
            )}

            <Button
              label={mode === 'signIn' ? t('Entrar') : t('Crear cuenta')}
              onPress={() => void submit()}
              loading={submitting}
              disabled={submitting}
              fullWidth
            />

            {mode === 'signIn' && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('He olvidado mi contraseña')}
                onPress={() => {
                  setFormOpen(false);
                  router.push('/auth/reset-password');
                }}
                style={{ minHeight: touchTarget, justifyContent: 'center' }}
              >
                <AppText variant="labelMd" style={{ textDecorationLine: 'underline' }}>
                  {t('¿Olvidaste tu contraseña?')}
                </AppText>
              </Pressable>
            )}

            {mode === 'signIn' && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Usar credenciales de la cuenta demo')}
                onPress={() => {
                  setEmail(demoHint.email);
                  setPassword(demoHint.password);
                }}
                style={{ minHeight: touchTarget, justifyContent: 'center' }}
              >
                <AppText variant="bodySm" tone="muted">
                  {t('Demo:')} {demoHint.email} · {demoHint.password}
                </AppText>
              </Pressable>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={mode === 'signIn' ? t('Ir a crear cuenta') : t('Ir a iniciar sesión')}
              onPress={() => {
                auth.reset();
                setMode(mode === 'signIn' ? 'signUp' : 'signIn');
              }}
              style={{ minHeight: touchTarget, justifyContent: 'center' }}
            >
              <AppText variant="labelMd" style={{ textDecorationLine: 'underline' }}>
                {mode === 'signIn'
                  ? t('¿No tienes cuenta? Crear una')
                  : t('¿Ya tienes cuenta? Iniciar sesión')}
              </AppText>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Cerrar formulario')}
              onPress={() => setFormOpen(false)}
              style={{ minHeight: touchTarget, alignItems: 'center', justifyContent: 'center' }}
            >
              <AppText variant="labelMd" tone="muted">
                {t('Cancelar')}
              </AppText>
            </Pressable>
          </Card>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

function inputStyle(active: boolean) {
  return {
    minHeight: 48,
    borderWidth: 1,
    borderColor: active ? colors.ink : colors.controlBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.card,
    color: colors.ink,
    fontSize: 15,
  };
}
