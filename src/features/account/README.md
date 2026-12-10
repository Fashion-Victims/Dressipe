# Bloque A · Cuenta y acceso

Pantalla 1 **Bienvenida y login** (US-01.1): hero de bienvenida, alta e inicio de sesión con email,
cuenta demo aislada, estados de carga y errores visibles. La sesión demo vive en memoria; la
persistencia real, recuperación de contraseña y redirects de auth son #11/#12.

## Estructura

- `src/contracts/account/index.ts`: tipos `Session`, `ProfileRef`, `Credentials`, errores y validación.
- `src/features/account/demoAccount.ts`: store puro en memoria con la cuenta demo (`demo@dressipe.app` /
  `demo1234`), alta de cuentas sin perfil y login/logo.
- `src/features/account/authMachine.ts`: estados `idle/submitting/success/error`, normalización de
  fallos y `destinationFor(hasProfile)`.
- `src/features/account/runtime.ts`: runtime fixture (inyectable para el adaptador real de #11).
- `src/features/account/useAuth.ts`: hook de envío y demo.
- `src/features/account/WelcomeScreen.tsx`: UI con collage, modal de login/registro y navegación a
  `/today` (con perfil) o `/onboarding/style` (usuaria nueva).

## Comportamiento

- Email normalizado y validado; contraseña mínima de 8 caracteres.
- Credenciales incorrectas → error visible y reintentable; email repetido → `EMAIL_IN_USE`.
- La cuenta demo entra siempre en el perfil aislado `demo-user-001` y va a Hoy.
- Una cuenta nueva queda sin perfil y va al onboarding.
- Sin credenciales reales ni red: todo el flujo funciona en modo fixture.

## Pendiente (no simulado como terminado)

- `#11`: Supabase Auth real, persistencia de sesión, confirmación de email, recuperación, demo aislada.
- `#12`: rutas `/auth/callback` y `/auth/reset-password`, redirects y enlaces caducados.
- Las imágenes del hero son ilustraciones propias de `assets/wardrobe/`; no fotos reales.

## Verificación

```sh
npm run test:domain-a   # validación, store demo, máquina de auth y destino
npm run lint
npm run typecheck
npm run build:web
```
