# Bloque A · Cuenta y acceso

Pantalla 1 **Bienvenida y login** (US-01.1): hero de bienvenida, alta e inicio de sesión con email,
cuenta demo aislada, estados de carga y errores visibles. La sesión demo vive en memoria; la
persistencia real, recuperación de contraseña y redirects de auth son #11/#12.

## Estructura

- `src/contracts/account/index.ts`: tipos `Session`, `ProfileRef`, `Credentials`, errores y validación.
- `src/features/account/demoAccount.ts`: store puro en memoria con la cuenta demo (`demo@dressipe.app` /
  `demo1234`), alta de cuentas sin perfil y login/logo.
- `src/features/account/authMachine.ts`: estados `idle/submitting/success/error`, normalización de
  fallos y `destinationFor(isOnboarded(profile, session))`.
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

## Perfil (US-16.1)

- `ProfileScreen.tsx` + `useProfileScreen.ts`: carga sesión/perfil, estados de carga/error, tarjeta
  de cuenta, foto de cuerpo (enlace a onboarding), estilo/ciudad, idioma, privacidad y cierre de sesión.
- `profileView.ts`: nombre/iniciales desde el email, resumen de estilo/ciudad, estado de foto y texto
  de privacidad (18+, IA, Clothsy 24 h, almacenamiento privado) — US-16.3.
- El borrado de cuenta usa `ProfilePort.deleteAccount()`: funciona en el mock (demo) y en live llama a
  la Edge Function `delete-account`, que **aún debe implementarse/desplegarse** en #72. El cierre de
  sesión sí es real (Auth local + Supabase).
- La card «Tu foto de cuerpo» enseña la foto entera con URL firmada (1 h) y se actualiza al volver a
  la pantalla. Si no hay foto o no carga, sale un icono.

## Modo real (Supabase)

Define en `.env.local`:

```sh
EXPO_PUBLIC_ACCOUNT_MODE=live
EXPO_PUBLIC_SUPABASE_URL=https://<proyecto>.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<clave-publica>
```

El adaptador `createSupabaseAccount` usa Auth por REST (`/auth/v1/token`, `/auth/v1/signup`,
`/auth/v1/logout`), guarda la sesión en AsyncStorage (también en web), renueva el token caducado con
`refresh_token` y mapea `profiles` desde PostgREST. Con confirmación de email activa, el alta devuelve
«Revisa tu correo» en vez de una sesión. En live, el botón demo entra
con la cuenta del seed `demo@dressipe.local` / `dressipe-demo` (en fixture sigue siendo
`demo@dressipe.app` / `demo1234`). En un proyecto alojado, crea una cuenta demo y define
`EXPO_PUBLIC_DEMO_EMAIL` y `EXPO_PUBLIC_DEMO_PASSWORD`; su UUID debe ser el de
`public.demo_user_id()` para que sea de solo lectura.

Demo de solo lectura: `20261211100000_a_profiles_demo_readonly.sql` impide que la cuenta demo
cree, edite o borre su perfil (storage ya lo cubre `20261210131000_shared_demo_storage.sql`).
Prueba SQL: `supabase/tests/a_profiles_rls.test.sql` (`npm run test:rls`, con Docker).

Redirects: `supabase/config.jsonc` permite `/auth/callback` y `/auth/reset-password` en
`localhost:8081`, `127.0.0.1:8081`, Expo Go (`exp://…/--/`) y `dressipe://`. En el proyecto alojado
hay que añadir las mismas rutas del dominio real en Authentication → URL Configuration.

Migraciones y buckets: [`supabase/README.md`](../../../supabase/README.md).

## Pendiente (no simulado como terminado)

- `#12`: rutas `/auth/callback` y `/auth/reset-password`, redirects y enlaces caducados.
- Validación real de Auth/RLS con dos usuarias en los hitos de #83.
- Las imágenes del hero son ilustraciones propias de `assets/wardrobe/`; no fotos reales.

## Verificación

```sh
npm run test:domain-a   # validación, store demo, máquina de auth y destino
npm run lint
npm run typecheck
npm run build:web
```

## Kit de contrato v1.1 (US-00.8, #84)

Puertos públicos, fixtures, dobles y pruebas aisladas de perfil, consentimiento, foto de cuerpo y
try-on. Es aditivo: no cambia `AccountPort` ni el flujo de auth anterior.

| Archivo                                  | Rol                                                                                      |
| ---------------------------------------- | ---------------------------------------------------------------------------------------- |
| `src/contracts/account/result.ts`        | `Result<T>`, `Failure`, `DomainError`, `result`/`unwrap`                                 |
| `src/contracts/account/profile.ts`       | Validación de `ProfileRef`, `CityRef`, consentimiento 18+, foto y `AssetRef`             |
| `src/contracts/account/ports.ts`         | `ProfilePort`, publish/consume de `AccountPort` y `ProfilePort`, `GeocodingPort` (C)     |
| `src/contracts/tryon/*`                  | `TryonRequest`, `TryonRef`, `TryonPort` y puertos de B/C/D                               |
| `src/features/account/fixtures.ts`       | `demo-user-001`, perfiles completo/vacío, ciudades y estados de carga/vacío/error/éxito  |
| `src/features/account/mock.ts`           | `ProfilePort` en memoria (escenarios `success`, `empty`, `error`)                        |
| `src/features/account/profileApi.ts`     | Adaptador real: `profiles`, bucket `body-photos`, función `delete-account`               |
| `src/features/account/profileRuntime.ts` | Cambio fixture/live sin tocar las pantallas                                              |
| `src/features/account/http.ts`           | Cliente HTTP de Supabase y mapeo de errores                                              |
| `src/features/account/doubles.ts`        | Doble de `searchCities` de C                                                             |
| `src/features/tryon/*`                   | Fixtures, dobles de B/C/D, proveedor falso, adaptador real (`Idempotency-Key`) y runtime |
| `assets/account/welcome`, `assets/tryon` | Fotos del diseño: collage de bienvenida y resultado demo del try-on                      |

La sesión llega desde `AccountPort.getSession()`:

```ts
// Expo only inlines EXPO_PUBLIC_* read one by one, so build the env object explicitly.
const env = {
  EXPO_PUBLIC_ACCOUNT_MODE: process.env.EXPO_PUBLIC_ACCOUNT_MODE,
  EXPO_PUBLIC_TRYON_MODE: process.env.EXPO_PUBLIC_TRYON_MODE,
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
};
const { account } = getAccountRuntime();
const { profile } = createProfileRuntime(env, () => account.getSession());
const { tryon } = createTryonRuntime(env, profile, () => account.getSession());
```

Reglas: `updateProfile` solo acepta `styleTags`, `city` y `consent`; la foto exige consentimiento
18+ (`CONSENT_VERSION`), JPG/PNG/WebP de hasta 4 MB, ruta `body-photos/<userId>/…` y se deshace si
falla el perfil. `/tryon/[id]` recibe un `outfitId`; un reintento conserva su `Idempotency-Key`.
Tras `deleteAccount` la pantalla llama a `account.signOut()`.

Estas pruebas no demuestran RLS, Auth real ni una llamada real a Clothsy (#90, #83).

## Enlaces de correo: confirmación y recuperación (US-01.3, #12)

Rutas nuevas, sin tocar el layout de US-00.2 (Expo Router las descubre solo):

| Ruta                   | Qué hace                                                                                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/auth/callback`       | Valida el enlace de confirmación y redirige a `/today` u `/onboarding/style`. Un enlace de recuperación sigue en `/auth/reset-password`.                     |
| `/auth/reset-password` | Sin enlace: pide el email y envía el correo. Con enlace válido: nueva contraseña (dos veces). Al terminar cierra la sesión de recuperación y vuelve a login. |

| Archivo                                    | Papel                                                                                 |
| ------------------------------------------ | ------------------------------------------------------------------------------------- |
| `src/contracts/account/authLinks.ts`       | `AuthLinkPort`, `parseAuthLink`, `linkParamsFromUrl`, `safeRedirect` y su allowlist.  |
| `src/features/account/authLinksApi.ts`     | Adaptador Supabase: `/recover`, `/resend`, `/verify`, `/user` (GET y PUT), `/logout`. |
| `src/features/account/authLinksDemo.ts`    | Adaptador fixture con bandeja de salida (`outbox`, `lastEmail`) para tests y demo.    |
| `src/features/account/authLinkFlow.ts`     | Lógica pura de las dos pantallas (`resolveAuthCallback`, `resolveResetStage`).        |
| `src/features/account/authLinksRuntime.ts` | Elige fixture o live con `EXPO_PUBLIC_ACCOUNT_MODE`, como `runtime.ts`.               |
| `src/features/account/AuthLinkScreens.tsx` | UI de ambas rutas.                                                                    |

Reglas:

- Solo se redirige a rutas internas exactas de `AUTH_REDIRECT_ALLOWLIST`; un `next` externo o desconocido se ignora.
- Errores visibles: `LINK_INVALID`, `LINK_EXPIRED`, `LINK_USED`, `RATE_LIMITED`, `SAME_PASSWORD`, `WEAK_PASSWORD`, `NETWORK`.
- Un enlace se usa una vez: se guarda una huella (no el token) de los últimos 20 enlaces consumidos.
- Pedir recuperación o reenvío responde igual exista o no la cuenta.
- En web los tokens se borran de la barra de direcciones tras leerlos.
- Los enlaces PKCE (`?code=`) no se aceptan: este cliente usa el flujo de enlaces con tokens.

Modo demo: tras «Enviar enlace» aparece «Abrir enlace de prueba», que abre el enlace de la bandeja falsa.

Modo real: en Supabase → Authentication → URL Configuration, añadir a _Redirect URLs_
`dressipe://auth/callback`, `dressipe://auth/reset-password` y las mismas rutas del dominio web
(por ejemplo `http://localhost:8081/auth/callback`). En Expo Go la URL lleva el prefijo `exp://…/--/`.

Pruebas: `npm run test:domain-a` (archivo `tests/domain-a/authLinks.test.mjs`).

## Pantalla 2 · Tu estilo y ciudad (US-02, #13)

Ruta `/onboarding/style` (paso 2 de 3). La usuaria elige uno o varios estilos, sus colores favoritos
y su ciudad. «Continuar» guarda en `profiles` y va a `/onboarding/body-photo`; «Saltar» va allí sin
guardar.

| Archivo                                     | Papel                                                                               |
| ------------------------------------------- | ----------------------------------------------------------------------------------- |
| `src/contracts/account/style.ts`            | Catálogo: 5 estilos (`casual`, `classic`, `sporty`, `boho`, `minimal`) y 5 colores. |
| `src/features/account/styleOnboarding.ts`   | Lógica pura: borrador, búsqueda de ciudad, validación y guardado.                   |
| `src/features/account/onboardingRuntime.ts` | Perfil (mock o Supabase) y geocoding (doble del kit o contrato weather de C).       |
| `src/features/account/StyleScreen.tsx`      | UI fiel a la maqueta de Stitch `your_style`.                                        |
| `assets/account/onboarding-style/`          | Fotos de cada estilo.                                                               |

Reglas:

- Hace falta al menos un estilo para continuar (`STYLE_REQUIRED`); si no, se puede saltar.
- La ciudad solo vale si se elige de los resultados de `searchCities` (contrato weather de C). Texto
  escrito sin elegir resultado → `CITY_NOT_SELECTED`. En fixture se usa `createFakeGeocoding`; en live,
  `publishGeocodingPort(createOpenMeteoGeocoding())` desde `src/lib/weather/index.ts`.
- Campo nuevo aditivo `favoriteColors?: string[]` en `ProfileRef` (columna `favorite_colors`,
  migración `20261211110000_a_profiles_favorite_colors.sql`). Los consumidores v1 lo ignoran.
- En fixture, una usuaria nueva recibe un perfil vacío al primer acceso, como el trigger
  `on_auth_user_created` de Supabase.

Pruebas: `tests/domain-a/styleOnboarding.test.mjs`.

## Pantalla 3 · Foto de cuerpo y consentimiento (US-03, #16)

Ruta `/onboarding/body-photo` (paso 3 de 3), fiel a la maqueta de Stitch `your_try_on_photo`. La
usuaria hace una foto o la elige de la galería con una guía de pose, confirma que tiene 18 años o más y
acepta el uso de la foto para el probador. «Terminar» guarda y va a `/today` sin dejar volver atrás.

| Archivo                                       | Papel                                                                      |
| --------------------------------------------- | -------------------------------------------------------------------------- |
| `src/features/account/bodyPhotoOnboarding.ts` | Lógica pura: casillas, validación de la foto, plan de compresión, guardar. |
| `src/features/account/bodyPhotoImage.ts`      | Cámara o galería (`expo-image-picker`) y compresión JPEG (manipulator).    |
| `src/features/account/bodyPhotoCheckApi.ts`   | Cliente de `check-body-photo` (live) y doble para la demo.                 |
| `src/features/account/BodyPhotoScreen.tsx`    | UI: guía de pose, consejos, casillas, privacidad y estados.                |

Reglas:

- «Terminar» solo se activa con las dos casillas marcadas. Primero guarda `consent` (versión
  `CONSENT_VERSION`, `adultConfirmed: true`) y después sube la foto, porque la subida exige consentimiento.
- La foto es opcional en este paso: sin foto se guarda solo el consentimiento.
- Foto no válida (`INVALID_PHOTO`): no es una imagen, mide menos de 320 × 480 px o es horizontal.
- Comprobación de cuerpo entero (#19): al elegir la foto se envía una copia de 768 px a la Edge Function
  `check-body-photo` (`supabase/functions/_shared/a-body-check-*.mjs`), que pregunta a un modelo de
  visión cuántas personas hay y si se ven cabeza y pies. Rechaza selfies (`NOT_FULL_BODY`), fotos sin
  persona (`NO_PERSON`) y con varias (`MULTIPLE_PEOPLE`). La función exige sesión, no guarda la foto ni
  describe el cuerpo. Si el servicio falla, «Reintentar» repite la comprobación; «Terminar» no sube
  fotos sin comprobar (`PHOTO_NOT_CHECKED`). Reglas compartidas en `src/contracts/account/bodyPhotoCheck.ts`.
- Secretos de la función: `A_AI_API_KEY` (obligatorio), `A_AI_MODEL` (por defecto `gpt-4o-mini`),
  `A_AI_BASE_URL` y `A_ALLOWED_ORIGINS` (orígenes web separados por comas, p. ej.
  `http://localhost:8081,http://localhost:8082`). Sin clave responde `AI_NOT_CONFIGURED`. Con la
  API gratuita de Gemini: `A_AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai` y
  `A_AI_MODEL=gemini-3.5-flash-lite` (`gemini-2.5-flash` ya no está disponible para cuentas nuevas).
- Prueba local: `npm run db:start`, `npx supabase functions serve check-body-photo --env-file
supabase/functions/.env` y la app en modo `live` contra `http://127.0.0.1:54321`.
- En la demo sin conexión no hay modelo de visión: el doble `createFakeBodyCheck` acepta la foto. La
  comprobación real solo funciona en modo `live`.
- Compresión (#18): lado largo máximo 2048 px y JPEG con calidad decreciente hasta quedar en ≤4 MB
  (`PHOTO_TOO_LARGE` si no lo consigue). Se guarda en el bucket privado `body-photos`, carpeta
  `<userId>/`, y la ruta en `profiles.body_photo_path`.
- Si la subida falla, el consentimiento queda guardado y «Reintentar» solo repite la subida.
- «Borrar foto» borra el archivo y la ruta; «Descartar foto» olvida una foto aún no subida.
- Al volver, las casillas aparecen marcadas si ya hay consentimiento y se indica si hay foto guardada.

Pruebas: `tests/domain-a/bodyPhotoOnboarding.test.mjs` y `bodyCheckFunction.test.mjs`. La cámara real solo se prueba en el móvil.

## Pantalla 12 · Try-on con Clothsy (US-12, #20)

Código en `src/features/tryon/`; servidor en `supabase/functions/tryon/` (ver su README).

- `/tryon/[id]` recibe un `outfitId`. Al entrar se prueba la primera prenda que se puede probar;
  el resto muestra «Probar». Zapatos, bolsos, accesorios, prendas archivadas o sin procesar
  aparecen deshabilitadas (`tryonPills.ts`).
- Estados por pastilla: sin probar, creando (anillo de progreso, sondeo cada 2,5 s), lista,
  rechazada o error (con «Reintentar» si sirve) y no se puede probar.
- Resultado: carrusel deslizable entre prendas listas, insignia «Hecho con IA», punto sobre la
  prenda en posición aproximada por categoría y «Antes / Después» con la foto de cuerpo.
- «Guardar en el lookbook» abre la ruta pública de D `/lookbook/save` con un `SaveLookRequest`
  (`saveLook.ts`); solo imágenes ya copiadas a `tryon-images`. Si la copia falla se avisa de
  la caducidad de 24 h.
- Modo demo (por defecto): outfit de ejemplo, sin red ni créditos; el «Antes» se oculta porque no
  hay foto de la misma persona. Modo real: `EXPO_PUBLIC_TRYON_MODE=live` + función `tryon`.
- B/C se leen con columnas del contrato y el token de la usuaria (`lookups.ts`); #83 puede
  inyectar sus puertas públicas con `configureTryonScreen`.
