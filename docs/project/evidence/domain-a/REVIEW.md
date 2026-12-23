# Calidad y evidencia · Bloque A (pantalla 1)

Revisión temprana de **Bienvenida y login** (US-01.1) para los hitos de #83. Capturas del build web
`npm run build:web` en modo demo, Chrome headless a 500 px, sin credenciales reales.

Referencia: [Stitch oficial](https://stitch.google.com/projects/7502021487195168571) (`welcome`) y
`dressipe_design_system.md`.

## Capturas

| Estado     | Imagen                                | Qué se comprueba                                                                                    |
| ---------- | ------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Bienvenida | ![Bienvenida](./screen-1-welcome.png) | Cabecera de marca, collage bento, tagline y acciones «Crear cuenta / Iniciar sesión / Cuenta demo». |
| Login      | ![Login](./screen-1-login.png)        | Modal con email/contraseña, mostrar contraseña, credenciales demo y cambio a registro.              |
| Error      | ![Error](./screen-1-login-error.png)  | Contraseña incorrecta: mensaje visible y formulario recuperable.                                    |
| Alta       | ![Alta](./screen-1-signup-name.png)   | Crear cuenta pide «Nombre» (1–40 caracteres); sin nombre sale «Escribe tu nombre».                  |

## Comportamiento verificado

- «Usar credenciales demo» + «Entrar» → `/today`.
- «Probar la cuenta demo» → `/today` con el perfil aislado `demo-user-001`.
- Contraseña incorrecta → error «Email o contraseña incorrectos» sin cerrar el formulario.
- Alta nueva (tests) → sin perfil y destino `/onboarding/style`.
- Perfil demo → ver la sección de la pantalla 16.
- `npm run test:domain-a`: 165 tests del dominio A (auth, enlaces, onboarding, perfil, borrado,
  try-on, contratos, dos usuarias, token caducado y red lenta) a 20-12-2026.

## Desviaciones con Stitch

- El collage usa fotos de `assets/account/welcome/`, sacadas del diseño original de Stitch.
- Lato no está empaquetada; sans del sistema.
- El formulario se abre en modal (el mockup enlaza a una pantalla aparte).

## Pendiente real (no declarado terminado)

- #11, #12 y #72 están cerradas. La validación alojada (dos identidades, RLS y borrado de Auth, BD y
  storage conservando la otra cuenta) consta en #83 (14 y 16 de diciembre).
- Prueba manual de teclado/autofill en Expo Go y auditoría con lector de pantalla.

# Pantalla 12 · Try-on (US-12)

Revisión para #90 frente a Stitch `try_on_creating` y `try_on_result`. Capturas del servidor web de
Expo en modo demo, Chromium headless a 390 px, sin credenciales ni llamadas a Clothsy.

## Capturas

| Estado    | Imagen                                  | Qué se comprueba                                                                                     |
| --------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Creando   | ![Creando](./screen-12-creating.png)    | Pills por prenda (creando / Probar / no se puede probar), anillo de progreso, «Hecho con IA».        |
| Resultado | ![Resultado](./screen-12-result.png)    | Hotspot, tarjeta de prenda con miniatura y flecha a su detalle, columna descargar/compartir/guardar. |
| Rechazo   | ![Rechazo](./screen-12-rejected.png)    | Blusa rechazada una vez en demo: mensaje recuperable y «Reintentar».                                 |
| Descarga  | ![Descarga](./screen-12-downloaded.png) | Aviso breve abajo: se cierra solo a los 3 s o con ✕.                                                 |

## Comportamiento verificado

- Descargar: en web baja `dressipe-look.jpg` y muestra un aviso breve «Imagen descargada» que se
  cierra solo a los 3 s o con ✕, sin mover los botones. Los errores (permiso denegado, imagen no
  compatible) quedan hasta cerrarlos. Usa `exportLookImage` de D (`src/features/lookbook/sharing.ts`),
  que resuelve Web Share/descarga, Android/iOS y permisos.
- Compartir: misma ruta del adaptador; cancelar no muestra mensaje. Solo por acción explícita, sin
  enlaces públicos.
- Corazón y «Guardar en el lookbook» abren la misma ruta `/lookbook/save` y se desactivan igual.
- Botones flotantes de 44 × 44 con etiqueta accesible; estado desactivado anunciado.
- `npm run test:domain-a`: `tryonExport.test.mjs` cubre la URI de la imagen (demo y firmada), los
  mensajes y los errores.

## Desviaciones con Stitch

- Textos en castellano; la maqueta está en inglés.
- El corazón guarda en el lookbook: no hay favoritos en el MVP.
- Sin el botón «Whole outfit»: el probador prueba prenda a prenda (US-12).
- La imagen se recorta centrada (`cover`); la maqueta ancla arriba (`object-top`).
- Sin el recuadro que resalta la prenda al pulsar el hotspot.
- «Guardar en el lookbook» abre una página, no una hoja inferior: la hoja es de D y se ha pedido
  el cambio en #83.

## Pendiente real

- Probar descargar/compartir en Android (Expo Go/APK) con permiso concedido y denegado.
- Try-on real de la demo con Clothsy alojado. `A_CLOTHSY_API_KEY` y `A_TRYON_PROVIDER` están
  configuradas en Supabase desde el 17/12 y la función `tryon` está activa (ver US-17.2).

# Pantalla 16 · Perfil y privacidad (US-16)

Revisión para #90 frente a Stitch `profile`. Capturas del servidor web de Expo en modo demo
(cuenta demo → icono de perfil), Chromium headless a 390 px, sin credenciales reales.

## Capturas

| Estado                | Imagen                                          | Qué se comprueba                                                                              |
| --------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Perfil                | ![Perfil](./screen-16-profile.png)              | Tarjeta de cuenta, foto de cuerpo con «Cambiar», estilo y ciudad, idioma, privacidad plegada. |
| Privacidad abierta    | ![Privacidad](./screen-16-privacy-open.png)     | Desplegable con los tres puntos de privacidad; el botón de borrado sigue visible.             |
| Borrado sin confirmar | ![Borrado](./screen-16-delete.png)              | Modal con aviso y campo «escribe ELIMINAR»; «Eliminar definitivamente» desactivado.           |
| Borrado confirmado    | ![Confirmado](./screen-16-delete-confirmed.png) | Con «eliminar» escrito el botón se activa (mayúsculas y espacios no importan).                |
| Editar nombre         | ![Editar nombre](./screen-16-edit-name.png)     | Lápiz junto al nombre: campo con Guardar/Cancelar; «Guardar» se desactiva si está vacío.      |
| Foto de perfil        | ![Opciones](./screen-16-avatar-sheet.png)       | Hoja inferior: galería, cámara (solo móvil) y «Quitar foto» si ya hay una.                    |
| Con foto              | ![Con foto](./screen-16-avatar.png)             | Cuenta nueva «Lucía G.» con foto recortada en cuadrado; insignia de cámara.                   |

## Comportamiento verificado

- Nombre y foto de perfil (US-16): alta con nombre → aparece en el perfil; editar a «Lucía G.»;
  subir una foto desde la galería (recorte cuadrado de 512 px, JPEG ≤ 2 MB). En demo la foto vive
  en memoria; en live va a `avatars/<uid>/` con URL firmada de 1 h y se borra con la cuenta.
  Tests en `profileNameAvatar.test.mjs`; RLS en `supabase/tests/a_profiles_name_avatar_rls.test.sql`
  (escrito, pendiente de ejecutar con Docker).
- Doble confirmación del borrado: botón → modal → escribir ELIMINAR. Cancelar o cerrar vacía el campo.
  Tests en `profile.test.mjs` (palabra exacta, minúsculas con espacios, vacía, incompleta y con texto de más).
- «Eliminar definitivamente» anuncia `disabled` hasta confirmar; el campo tiene etiqueta accesible.
- Privacidad: cabecera pulsable de 44 px que anuncia plegado/desplegado.
- Teclado en web: el foco recorre Volver → Cambiar → Estilo y ciudad → Privacidad → Eliminar →
  Cerrar sesión con el contorno de foco del navegador visible.
- Objetivos táctiles medidos: Volver 44×44, Cambiar 112×48, Estilo y ciudad 350×75, Privacidad 318×44,
  Eliminar 318×44, Cerrar sesión 350×48.
- En demo la sesión vive en memoria: recargar `/profile` pide iniciar sesión de nuevo (documentado en
  `src/features/account/README.md`). En live la sesión se guarda y se renueva.

## Contraste (WCAG, texto normal ≥ 4,5:1)

| Par de colores (`src/ui/theme.ts`)              | Contraste |
| ----------------------------------------------- | --------- |
| Texto `ink` sobre tarjeta `card`                | 14,78:1   |
| Texto `muted` sobre `card`                      | 6,44:1    |
| Texto `muted` sobre fondo `surface`             | 5,99:1    |
| Texto `muted` sobre `tint` (tarjeta de la foto) | 5,80:1    |
| Rojo `error` sobre `errorBg` (botón de borrado) | 5,78:1    |
| Blanco sobre `error` (Eliminar definitivamente) | 6,58:1    |
| `ink` sobre `primary` (botones principales)     | 8,40:1    |

El estado no depende solo del color: el botón de borrado lleva icono y texto, y el desactivado se anuncia.

## Desviaciones con Stitch

- Textos en castellano; la maqueta está en inglés («Account & settings»).
- Foto de perfil privada (bucket `avatars`) con iniciales si no hay; el subtítulo es el email (no hay
  contador de prendas en A). El nombre se elige en el alta y se edita con el lápiz (no está en Stitch).
- La tarjeta de la foto muestra un icono y «Foto añadida», no la miniatura ni «Updated 3 weeks ago».
- «Idioma» no es pulsable: solo hay castellano (propuesta de inglés pendiente del equipo).
- Privacidad plegable y botón «Eliminar mi cuenta y mis datos» (Stitch: «Delete my photo and data»):
  borra la cuenta completa, como pide US-16.
- Doble confirmación con ELIMINAR: Stitch no dibuja el modal; se añade para evitar borrados por error.

## Pendiente real

- Repetir en Expo Go (Android): teclado, lector de pantalla (TalkBack) y modal de borrado.

# Pantalla 2 · Tu estilo y ciudad (US-02)

Revisión para #90 frente a Stitch `your_style`. Cuenta nueva en modo demo (alta «Lucía» →
`/onboarding/style`), Chromium headless a 390 px.

## Capturas

| Estado        | Imagen                                | Qué se comprueba                                                           |
| ------------- | ------------------------------------- | -------------------------------------------------------------------------- |
| Vacía         | ![Vacía](./screen-2-empty.png)        | Paso 2 de 3, «Saltar», cinco estilos con foto, colores y ciudad.           |
| Sin estilo    | ![Error](./screen-2-error.png)        | «Continuar» sin estilo: «Elige al menos un estilo, o pulsa «Saltar»».      |
| Buscar ciudad | ![Ciudad](./screen-2-city-search.png) | Resultados al escribir «Bar» (doble de geocodificación de C en demo).      |
| Completa      | ![Completa](./screen-2-filled.png)    | Casual y Minimal marcados con check, Salvia elegido, Barcelona confirmada. |

## Comportamiento verificado

- Estilos como casillas (`checkbox` con estado marcado); colores como botones con estado
  seleccionado (`Chip` de `@/ui`); el estado se ve también con el icono ✓, no solo con el color.
- Teclado en web: Volver → Saltar → Casual → Clásico → Deportivo… con contorno de foco visible.
- Objetivos táctiles: estilos 169×172, Minimal 350×120, colores ≥ 70×44, Continuar 350×48.
- **Corregido en esta revisión:** «Volver» medía 40×40 y el campo «Tu ciudad» 37 px de alto;
  ahora 44×44 y 44 px.

## Desviaciones con Stitch

- Textos en castellano («Tell us what feels like you» → «Tu estilo»).
- Colores con nombre propio (Carbón, Salvia, Índigo, Rosa, Sol) como en la maqueta.

# Pantalla 3 · Foto de cuerpo y consentimiento (US-03)

Revisión para #90 frente a Stitch `your_try_on_photo`. Misma cuenta nueva, Chromium headless a
390 px. La comprobación de cuerpo entero usa el doble de demo (sin IA ni créditos).

## Capturas

| Estado       | Imagen                            | Qué se comprueba                                                                |
| ------------ | --------------------------------- | ------------------------------------------------------------------------------- |
| Vacía        | ![Vacía](./screen-3-empty.png)    | Marco guía, consejos, Hacer foto / Subir de la galería, «Terminar» desactivado. |
| Foto elegida | ![Elegida](./screen-3-picked.png) | Vista previa dentro del marco, «Descartar foto», «Hacer otra foto».             |
| Lista        | ![Lista](./screen-3-ready.png)    | Mayoría de edad y consentimiento marcados; «Terminar» lleva a `/today`.         |

## Comportamiento verificado

- «Terminar» desactivado hasta marcar las dos casillas, con el aviso «Marca las dos casillas para
  terminar.». Sin consentimiento no se sube la foto (`CONSENT_REQUIRED` en `scenarios.test.mjs` y
  `api.test.mjs`).
- En web «Hacer foto» abre el selector de archivos (no hay cámara); en Android/iOS abre la cámara.
- Teclado en web: Volver → Hacer foto → Subir de la galería → 18+ → Consentimiento → Política.
  «Terminar» desactivado se salta. Después el foco pasa al contenedor de desplazamiento sin contorno
  visible (menor, no bloquea).
- Objetivos táctiles: Volver 44×44, botones 350×48, casillas 350×44, Descartar 145×44.
- **Corregido en esta revisión:** «Volver» medía 40×40 (ahora 44×44) y el borde de la casilla sin
  marcar tenía 1,7:1 de contraste (`outline`); ahora usa `muted`, 6,4:1 (WCAG 1.4.11 pide 3:1).

## Desviaciones con Stitch

- Textos en castellano; «Set up virtual try-on» → «Prepara el probador virtual».
- La comprobación de cuerpo entero (US-03, #19) no está en la maqueta: rechaza fotos sin una
  persona de cuerpo entero antes de subirlas.

## Contraste de las pantallas 2 y 3

| Par de colores (`src/ui/theme.ts`)                 | Contraste     | Mínimo |
| -------------------------------------------------- | ------------- | ------ |
| Texto `ink` sobre `tint` (tarjeta seleccionada)    | 13,31:1       | 4,5:1  |
| Texto `muted` sobre `card` / `surface`             | 6,44 / 5,99:1 | 4,5:1  |
| Borde de casilla sin marcar (`muted` sobre `card`) | 6,44:1        | 3:1    |
| Icono ✓ de ciudad (`success` sobre `card`)         | 6,26:1        | 3:1    |

**Pendiente (compartido, `@/ui` de B):** el borde de los campos de texto (`outlineVariant` sobre
`card`, 1,24:1) y el de las tarjetas seleccionadas (`primary`, 1,76:1) no llegan a 3:1. En los
campos lo compensan la etiqueta visible y el contorno de foco; en las tarjetas, el icono ✓. Se
anota para el equipo, no se cambia el token desde A.

# Contratos: productor y consumidor (criterio 4)

Ejemplos reales del bloque A con tests ejecutables en CI (`npm run test:domain-a`). Los mocks
son dobles de otros dominios; la integración real se comprobó aparte en Supabase alojado.

| Productor → consumidor      | Qué se intercambia                                    | Prueba                                                                                                     |
| --------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| A (sesión) → B y D          | Sesión verificada, renovación y cierre                | `liveDomains.test.mjs`: «A session connects B and D; a live try-on saves through the real D adapter»       |
| A (try-on) → D (lookbook)   | `SaveLookRequest` con imágenes `tryon-images` propias | `tryonScreen.test.mjs`: «#20 isolated receiver: D accepts the route payload…»; `contract.test.mjs`         |
| B y C (dobles) → A (try-on) | `GarmentRef`/`OutfitRef` → `TryonRef` → D             | `scenarios.test.mjs`: «consumer: try-on an outfit (B and C doubles) → poll → ready image → D save request» |
| A (perfil) → C («Hoy»)      | `ProfileRef.displayName` (aditivo v1.1)               | `profileNameAvatar.test.mjs`; ejemplo en `docs/project/quality/CONTRACTS.md`                               |
| A → cualquiera (errores)    | Sobre `Result<T>` también en errores                  | `scenarios.test.mjs`: «producer: auth… keeps the Result envelope», «producer: profile requires…»           |

**Verificado de verdad (no con mocks)**, según #83 (14 y 16 de diciembre): dos identidades en el
Supabase alojado, RLS de perfiles y `tryons`, guardado de la imagen del try-on con los adaptadores
reales de A y D, y borrado de cuenta (Auth, BD y storage) conservando la otra cuenta.

**Pendiente, no se declara integrado:**

- Try-on real con Clothsy en el Supabase alojado: clave y proveedor configurados el 17/12;
  falta el recorrido real de la demo (US-17.2).
- Nombre en el saludo de «Hoy»: C todavía usa el nombre fijo de su demo.
- Migración `20261220120000_a_profiles_name_avatar.sql` y `delete-account` con `avatars`: sin
  desplegar en el Supabase alojado; RLS nuevo escrito y pendiente de `npm run test:rls`.

# Paquete demo A (US-17.2)

Paquete de #76 para la demo y los hitos de #83, con el mismo formato que B (#75). Todo en modo
`fixture`: no usa credenciales reales, llamadas a Clothsy ni créditos de IA.

## Contenido

- **Seed en formato contrato:** [`demo-account.seed.json`](./demo-account.seed.json). Contiene la cuenta
  demo (sin token), el consentimiento, el perfil completo y el vacío, las ciudades del doble de geocodificación,
  las prendas y el outfit propios de A, los try-ons (listo y rechazado) y los estados
  carga/vacío/error/éxito de perfil y try-on. Se genera desde `src/features/account/fixtures.ts` y
  `src/features/tryon/fixtures.ts`.
- **Manifiesto de medios:** [`media-manifest.json`](./media-manifest.json): 28 capturas y el clip, con
  pie en inglés, procedencia, `mode: fixture` y `contractVersion: v1.1`. Pasa
  `scripts/release/check-media.mjs`, el control de medios de la release de D.
- **Clip demo:** [`walkthrough-a.webm`](./walkthrough-a.webm) (390×844, 27 s). Es una grabación real de la
  app web con Playwright: bienvenida → recuperar contraseña por enlace → cuenta demo → perfil y
  privacidad → try-on del outfit demo (creando → resultado).

## Confirmación y recuperación (pantalla 1, US-01.3)

El criterio 1.1 de #76 pide que la demo enseñe estos estados. En modo demo los «correos» van a una
bandeja local (`authLinksDemo.ts`) y la propia pantalla abre el enlace.

| Estado                 | Imagen                                         | Qué se comprueba                                                        |
| ---------------------- | ---------------------------------------------- | ----------------------------------------------------------------------- |
| Pedir enlace           | ![Pedir](./screen-1-reset-request.png)         | «Recuperar contraseña» con el campo email.                              |
| Enlace enviado         | ![Enviado](./screen-1-reset-sent.png)          | Caduca en 1 hora y solo sirve una vez; botón «Abrir enlace de prueba».  |
| No coinciden           | ![No coinciden](./screen-1-reset-mismatch.png) | Las dos contraseñas distintas: «No se ha guardado» y formulario usable. |
| Contraseña actualizada | ![Actualizada](./screen-1-reset-done.png)      | «Listo» y botón para iniciar sesión.                                    |
| Enlace caducado        | ![Caducado](./screen-1-confirm-expired.png)    | `/auth/callback` con `otp_expired`: explica el error y deja reenviar.   |
| Confirmación reenviada | ![Reenviada](./screen-1-confirm-resent.png)    | Mensaje neutro: no revela si la cuenta existe.                          |

## Cómo se comprueba

```sh
npm run test:domain-a   # incluye demoPackage.test.mjs
node scripts/release/check-media.mjs docs/project/evidence/domain-a/media-manifest.json
```

`tests/domain-a/demoPackage.test.mjs` comprueba lo siguiente:

- El seed coincide con los fixtures: si cambia un fixture, el test falla hasta regenerar el seed.
- El seed pasa los parsers del contrato v1.1 y todo pertenece a `demo-user-001`.
- Mantiene una prenda que se puede probar, otra que no, y el estado rechazado.
- No contiene tokens, secretos ni más email que `demo@dressipe.app`.
- El manifiesto lista todas las capturas y el clip de la carpeta y pasa el control de medios.

Las capturas nuevas y el clip se hicieron con `npx expo export --platform web` en modo demo,
servido con `scripts/release/serve-preview.mjs` y Chromium headless a 390 px.

**Si cambia un fixture**, regenera el seed y revisa el diff:

```sh
UPDATE_SEED=1 npm run test:domain-a
```

## Procedencia de las imágenes

Todas las fotos del paquete salen del diseño original de Stitch: el collage de bienvenida
(`assets/account/welcome/`), las prendas y el avatar (`assets/dressipe_images/`) y el resultado demo
del try-on (`assets/tryon/tryon-demo.jpeg`). La foto de cuerpo de la demo real también es una imagen
de Stitch: no sale ninguna persona real, así que no hace falta consentimiento de terceros.

## Pendiente real (no se declara terminado)

- **Try-ons reales con Clothsy para la demo:** cuenta nueva en el Supabase alojado, foto de
  cuerpo de Stitch y tres prendas de Stitch como foto de producto. La clave y el proveedor ya están
  configurados (17/12). Entrarán en el manifiesto con `mode: real`, `approved` y procedencia.
- Grabación en dispositivo (Expo Go/APK) del bloque A.
