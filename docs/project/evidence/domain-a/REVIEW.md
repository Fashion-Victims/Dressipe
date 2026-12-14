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
