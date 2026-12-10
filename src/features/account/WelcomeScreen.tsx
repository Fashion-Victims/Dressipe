import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { AppText, Button, Card, StatusBanner, colors, radius, spacing, touchTarget } from '@/ui';
import { DEMO_EMAIL, DEMO_PASSWORD } from './demoAccount.ts';
import { destinationFor, type AuthResult } from './authMachine.ts';
import { useAuth, type AuthMode } from './useAuth.ts';

const welcomeImages = {
  dress: require('../../../assets/wardrobe/dress.png'),
  shirt: require('../../../assets/wardrobe/shirt.png'),
  jeans: require('../../../assets/wardrobe/jeans.png'),
};

export function WelcomeScreen() {
  const router = useRouter();
  const auth = useAuth();
  const [formOpen, setFormOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focused, setFocused] = useState<'email' | 'password' | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const submitting = auth.status === 'submitting';

  function openForm(next: AuthMode) {
    auth.reset();
    setConfirmation(null);
    setMode(next);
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
    router.replace(destinationFor(result.hasProfile));
  }

  async function submit() {
    const result = await auth.submit(mode, { email, password });
    goTo(result);
  }

  async function demo() {
    const result = await auth.demoLogin();
    if (result) router.replace(destinationFor(result.hasProfile));
  }

  return (
    <>
      <ScrollView contentContainerStyle={{ flexGrow: 1, backgroundColor: colors.surface }}>
        <View
          style={{
            width: '100%',
            maxWidth: 720,
            alignSelf: 'center',
            padding: spacing.page,
            paddingVertical: spacing.lg,
            gap: spacing.lg,
          }}
        >
          <View
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: radius.full,
                  backgroundColor: colors.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="shirt-outline" size={24} color={colors.onPrimary} />
              </View>
              <AppText variant="headlineMd">Dressipe</AppText>
            </View>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: colors.card,
                borderRadius: radius.full,
                paddingHorizontal: 12,
                paddingVertical: 6,
              }}
            >
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: colors.jasmineGreen,
                }}
              />
              <AppText variant="labelSm" tone="muted">
                Tu armario
              </AppText>
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: spacing.bento, height: 320 }}>
            <View
              style={{
                flex: 7,
                borderRadius: radius.card,
                overflow: 'hidden',
                backgroundColor: colors.tint,
              }}
            >
              <Image
                accessibilityLabel="Vestido de ejemplo"
                source={welcomeImages.dress}
                resizeMode="cover"
                style={{ width: '100%', height: '100%' }}
              />
            </View>
            <View style={{ flex: 5, gap: spacing.bento }}>
              <View
                style={{
                  flex: 1,
                  borderRadius: radius.card,
                  overflow: 'hidden',
                  backgroundColor: colors.card,
                }}
              >
                <Image
                  accessibilityLabel="Camisa de ejemplo"
                  source={welcomeImages.shirt}
                  resizeMode="cover"
                  style={{ width: '100%', height: '100%' }}
                />
              </View>
              <View
                style={{
                  flex: 1,
                  borderRadius: radius.card,
                  overflow: 'hidden',
                  backgroundColor: colors.tint,
                }}
              >
                <Image
                  accessibilityLabel="Vaquero de ejemplo"
                  source={welcomeImages.jeans}
                  resizeMode="cover"
                  style={{ width: '100%', height: '100%' }}
                />
              </View>
            </View>
          </View>

          <View style={{ gap: spacing.sm }}>
            <AppText variant="bodyMd" tone="muted">
              Estilo diario, sin prisa
            </AppText>
            <AppText variant="displayLgMobile" accessibilityRole="header">
              Viste lo que ya tienes
            </AppText>
          </View>

          <View style={{ gap: spacing.bento }}>
            <Button label="Crear cuenta" onPress={() => openForm('signUp')} fullWidth />
            <Button
              label="Iniciar sesión"
              variant="secondary"
              onPress={() => openForm('signIn')}
              fullWidth
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Probar la cuenta demo"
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
                {submitting ? 'Entrando…' : 'Probar la cuenta demo'}
              </AppText>
            </Pressable>
            {!formOpen && confirmation && (
              <StatusBanner
                tone="success"
                title="Revisa tu correo"
                message={
                  'Hemos enviado un enlace de confirmación a ' +
                  confirmation +
                  '. Ábrelo y vuelve a iniciar sesión.'
                }
              />
            )}
            {!formOpen && auth.status === 'error' && auth.error && (
              <StatusBanner
                tone="error"
                title="No hemos podido entrar"
                message={auth.error.message}
              />
            )}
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
              {mode === 'signIn' ? 'Iniciar sesión' : 'Crear cuenta'}
            </AppText>
            <AppText variant="bodySm" tone="muted">
              {mode === 'signIn'
                ? 'Vuelve a tu armario y a tus combinaciones.'
                : 'Crea tu cuenta para guardar prendas y looks.'}
            </AppText>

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
                placeholder="tu@email.com"
                placeholderTextColor={colors.muted}
                style={inputStyle(focused === 'email')}
              />
            </View>

            <View style={{ gap: 6 }}>
              <AppText variant="labelMd" tone="muted">
                Contraseña
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <TextInput
                  accessibilityLabel="Contraseña"
                  value={password}
                  onChangeText={setPassword}
                  onFocus={() => setFocused('password')}
                  onBlur={() => setFocused(null)}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  textContentType="password"
                  autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
                  placeholder="Mínimo 8 caracteres"
                  placeholderTextColor={colors.muted}
                  style={[inputStyle(focused === 'password'), { flex: 1, paddingRight: 44 }]}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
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
                title="No hemos podido continuar"
                message={auth.error.message}
              />
            )}

            <Button
              label={mode === 'signIn' ? 'Entrar' : 'Crear cuenta'}
              onPress={() => void submit()}
              loading={submitting}
              disabled={submitting}
              fullWidth
            />

            {mode === 'signIn' && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Usar credenciales de la cuenta demo"
                onPress={() => {
                  setEmail(DEMO_EMAIL);
                  setPassword(DEMO_PASSWORD);
                }}
                style={{ minHeight: touchTarget, justifyContent: 'center' }}
              >
                <AppText variant="bodySm" tone="muted">
                  Demo: {DEMO_EMAIL} · {DEMO_PASSWORD}
                </AppText>
              </Pressable>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={mode === 'signIn' ? 'Ir a crear cuenta' : 'Ir a iniciar sesión'}
              onPress={() => {
                auth.reset();
                setMode(mode === 'signIn' ? 'signUp' : 'signIn');
              }}
              style={{ minHeight: touchTarget, justifyContent: 'center' }}
            >
              <AppText variant="labelMd" style={{ textDecorationLine: 'underline' }}>
                {mode === 'signIn'
                  ? '¿No tienes cuenta? Crear una'
                  : '¿Ya tienes cuenta? Iniciar sesión'}
              </AppText>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar formulario"
              onPress={() => setFormOpen(false)}
              style={{ minHeight: touchTarget, alignItems: 'center', justifyContent: 'center' }}
            >
              <AppText variant="labelMd" tone="muted">
                Cancelar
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
    borderColor: active ? colors.ink : colors.outlineVariant,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.card,
    color: colors.ink,
    fontSize: 15,
  };
}
