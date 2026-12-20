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

- El collage usa ilustraciones propias de `assets/wardrobe/`, no fotos de estilo de vida.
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
- Try-on real con Clothsy alojado: falta `A_CLOTHSY_API_KEY` en Supabase (#83).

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
