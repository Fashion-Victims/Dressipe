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

## Comportamiento verificado

- «Usar credenciales demo» + «Entrar» → `/today`.
- «Probar la cuenta demo» → `/today` con el perfil aislado `demo-user-001`.
- Contraseña incorrecta → error «Email o contraseña incorrectos» sin cerrar el formulario.
- Alta nueva (tests) → sin perfil y destino `/onboarding/style`.
- Perfil demo → `Cuenta y ajustes`, resumen `casual · minimal · Barcelona`, privacidad y confirmación
  de borrado. En demo el borrado funciona; en live falta desplegar la función `delete-account` (#72).
- `npm run test:domain-a`: 7 tests (validación, store demo, máquina de auth y destino).

## Desviaciones con Stitch

- El collage usa ilustraciones propias de `assets/wardrobe/`, no fotos de estilo de vida.
- Lato no está empaquetada; sans del sistema.
- El formulario se abre en modal (el mockup enlaza a una pantalla aparte).

## Pendiente real (no declarado terminado)

- #11: adaptador Supabase y persistencia implementados; falta validarlos contra el proyecto real
  (dos usuarias, confirmación de email y RLS). Ver `supabase/README.md`.
- #12: `/auth/callback`, `/auth/reset-password`, redirects y enlaces caducados.
- #72: Edge Function `delete-account` (Auth + BD + storage) y validación real del borrado.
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
