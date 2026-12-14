# Revisión visual D contra Stitch

Referencia: exportación del prototipo oficial aportada por Elena en [PR #105](https://github.com/Fashion-Victims/Dressipe/pull/105), commit `0a280f43198f4dbd4b7c12c1c6bc5d4a3a6d7b4c`. Se leyeron el design system y las pantallas inspiration, your_version, lookbook y try_on_save_look; se renderizaron a 390 px para revisar jerarquía, formas y distribución.

Las imágenes remotas de Google del export redirigen a inicio de sesión y no cargan. La comparación cubre su estructura, paleta y tipografía; no certifica el contenido fotográfico. La referencia HTML permanece fuera del código de la app. Las capturas y render.json se conservan localmente en `github-project-1/domain-d-evidence/stitch-0a280f4`.

## Hallazgos y corrección en PR #118

| Elemento | Hallazgo | Corrección |
| --- | --- | --- |
| Paleta | D duplicaba una paleta verde distinta de Stitch | Consume `src/ui/theme.ts`: Aqua Splash #96CDD0, texto #1E2A2B, superficie #F6F7F5 |
| Formas y espaciado | Tarjetas con borde y radio 24, botones con radio 14 | Tarjetas sin borde duro con radio 28, botones/campos redondeados, márgenes 20 y separación 12/16 |
| Jerarquía | Título móvil de 34 y texto secundario fuera de escala | Tokens compartidos: título móvil 28/36, sección 20/28 y cuerpo 16/26 |
| Tu versión | En móvil se apilaban inspiración y resumen; faltaba el collage comparativo | Inspiración y prendas seleccionadas lado a lado también en móvil; el cambio de prenda actualiza el collage |
| Lookbook | Las tarjetas exigían 240 px y quedaban en una columna móvil | Rejilla adaptable a dos columnas, conservando área táctil y nombres legibles |
| Android | El estilo callback no conservaba el área táctil; aparecían nombres de ruta en la cabecera | Estilo de objeto, comprobación nativa >=48 dp, títulos «Tu look» y «Guardar look» |

## Diferencias y límites que permanecen explícitos

- Lato no está empaquetada en el kit común: se usa la fuente del sistema, igual que los otros componentes. Es una desviación registrada en `src/ui/README.md`.
- D presenta textos en castellano y una insignia de demo. No copia los cuatro looks, porcentajes de similitud ni contadores mensuales del mockup como si fueran datos reales.
- La portada conserva un ejemplo ilustrado y las validaciones de URL/captura. El historial de inspiraciones del mockup no forma parte del puerto v1.1 disponible; la colección persistente es Lookbook.
- La navegación global pertenece a A y los tokens compartidos a B; esta corrección los consume sin reemplazar sus módulos.
- No se declara equivalencia píxel a píxel, revisión con lector de pantalla ni validación de fotos reales. El cotejo final de la experiencia integrada se conserva en #83.

## Evidencia reproducible

La PR #118 ejecuta los ocho recorridos web en móvil/escritorio y compila el APK actual para los dos recorridos Android. Sus artefactos conservan capturas, vídeo, JUnit y `touch-targets.json` con dimensiones de la jerarquía nativa. Consultar los checks de esa PR para el resultado de la revisión exacta. Los tests del kit compartido comprueban contraste de los pares usados por D; lint y TypeScript verifican su consumo.

Capturas adicionales revisadas de la interfaz b377284 (la interfaz no cambia en c93c6ac), con fixtures originales: [foco visible](evidence/visual/01-inspiration-focus.png), [comparación móvil](evidence/visual/02-comparison-mobile.png) y [rejilla Lookbook](evidence/visual/03-lookbook-grid-mobile.png). El [informe de medición web](evidence/visual/checks.json) registra foco, dimensiones y ausencia de errores de página.

Android #118: dos recorridos aprobados y controles medidos en 52 dp. [Evidencia nativa](evidence/android-runtime.json).
