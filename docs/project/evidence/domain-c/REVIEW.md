# Calidad y evidencia — Bloque C (US-17.3 / #77)

Revisión del bloque de tiempo y outfits (pantallas 4 y 9–11) para los hitos F1 de #83. Las capturas
y el clip se generaron desde el build web (`npm run build:web`) en modo fixture, sin credenciales ni
llamadas de IA/tiempo reales, con Playwright (Chromium headless) a 430×932 px (escala 2).

Referencia visual: [Stitch oficial](https://stitch.google.com/projects/7502021487195168571).
Contrato canónico: `contracts/manifest.json` (v1.1) y `docs/project/quality/CONTRACTS.md`.

## Capturas

| Pantalla | Imagen | Qué se comprueba |
| --- | --- | --- |
| 4 — Hoy | ![Hoy](./screen-4-today.png) | Saludo, tarjeta de tiempo (ciudad + temperatura + consejo), último look con `Usado 5 veces`, CTA "¿Qué me pongo hoy?" y accesos a armario/inspiración. |
| 9 — ¿Qué me pongo? | ![Qué me pongo](./screen-9-what-to-wear.png) | Selector de ocasión y estado de ánimo, tarjeta de tiempo con acción de editar ubicación, aviso de armario con pocas prendas, CTA "Generar 3 looks". |
| 10 — Propuestas | ![Propuestas](./screen-10-suggestions.png) | 3 propuestas con miniatura, categorías/colores, explicación "Por qué funciona" y acción "Ver outfit"; botón "Regenerar" y "Cambiar criterios". |
| 10 — Regenerar | ![Propuestas regeneradas](./screen-10-suggestions-regenerated.png) | Estado tras regenerar (rotación/recarga de propuestas) manteniendo la misma pantalla y controles. |
| 11 — Detalle outfit | ![Detalle outfit](./screen-11-outfit-detail.png) | Cabecera con ocasión y usos (`Usado 5 veces`), "Por qué funciona", lista "En este look" con acciones de cambiar prenda, y acciones Probar/Guardar/Me lo he puesto. |

## Paquete de fixtures C (US-17.3)

- **Fixtures coherentes de tiempo/outfits** derivados de los IDs sintéticos publicados en #1:
  `demo-user-001`, `demo-garment-top-001`, `demo-garment-bottom-001`, `demo-outfit-001`.
  No dependen del seed real de B.
- **Fuente de código (propia, ya versionada):** `src/features/outfits/fixtures.ts` y
  `src/lib/weather/fixtures.ts` (ciudades, 3 estados de clima, 2 outfits, sugerencias, 10 prendas
  sintéticas y 5 eventos de uso).
- **Seed en formato contrato** para revisión/importación: [`demo-outfits.seed.json`](./demo-outfits.seed.json).
  Incluye ciudades, clima (nublado/lluvia/cálido), outfits y los 5 `wear_events` con instantánea
  `garmentIds` + `occurredAt` + `idempotencyKey`.
- **Manifiesto de medios:** [`media-manifest.json`](./media-manifest.json)
  (`mode: fixture`, `contractVersion: v1.1`).
- **Clip demo:** [`walkthrough-c.webm`](./walkthrough-c.webm) (430×932, ~14 s), grabado con
  Playwright sobre el export web fixture (pantallas 4, 9, 10, regenerar, 11). `mode: fixture`.
  No se convirtió a mp4 porque `ffmpeg` no está disponible en esta máquina; el manifiesto registra
  el formato real.

## Historial inmutable y métricas de reutilización (calidad 1.1)

El outfit `demo-outfit-001` tiene **5 usos históricos** (`demo-wear-1..5`, 2026-12-01..05) con
instantánea `garmentIds: [demo-garment-top-001, demo-garment-bottom-001]`.

- **Editar/archivar no mueve el pasado:** el contador `wornCount` y el uso por prenda se derivan de
  eventos reales (`wear_events` / `wear_event_items`), no de la composición mutable del outfit.
  Cambiar una prenda del outfit o archivar una prenda no altera los 5 eventos ya registrados.
- **Idempotencia:** `markOutfitWorn` usa `(userId, idempotencyKey)`; repetir la misma clave devuelve
  el evento original (`replayed: true`) sin incrementar; reutilizarla con otro payload produce
  `IDEMPOTENCY_CONFLICT`.
- **Evidencia automatizada (propia):**
  - `tests/domain-c/database.test.mjs`: migraciones/RPC reales sobre PGlite con roles y claims
    simulados (RLS, atomicidad, rollback, idempotencia, inmutabilidad tras edición y cuenta demo).
  - `tests/domain-c/outfit-detail.wear.test.mjs`: clave de idempotencia, replay, reintento con la
    misma clave, aislamiento de handoff A/D.
  - `tests/domain-c/adapters.test.mjs` y `tests/domain-c/contract.test.mjs`: serialización,
    errores y compatibilidad del contrato.

## Comparación con Stitch y desviaciones

- Se mantiene la estructura de las pantallas 4/9/10/11: portada "Hoy" con tiempo + último look + CTA,
  selector de ocasión/ánimo + tiempo, propuestas con explicación y regenerar, detalle con prendas,
  explicación y acciones de probar/guardar/uso.
- **Modo fixture/web:** las capturas son del export web en modo fixture (sin datos reales de cuenta
  ni Open-Meteo/LLM). Los datos reales comunes se verifican en #83.
- **Tipografía/iconos:** se usa la configuración del proyecto (sistema/Expo) y no una exportación
  pixel-perfect de Stitch.
- **Navegación:** Expo Router muestra cabecera nativa; el contenido respeta la jerarquía de la
  pantalla.
- **Clima:** en fixture muestra Barcelona 14°C nublado (dato sintético) para que el flujo sea
  reproducible sin red.

## Accesibilidad (revisión de código + captura)

- Botones/enlaces con `accessibilityRole="button"` y `accessibilityLabel` donde aplica
  (editar ubicación, regenerar, ver outfit, cambiar, probar, guardar, me lo he puesto).
- `accessibilityState` para `disabled`/`selected` (chips de ocasión/ánimo, CTA deshabilitado,
  regenerando).
- Errores mostrados con `StatusBanner` (roles/alerta en UI compartida) y textos visibles, no solo color.
- Objetivos táctiles de 48–54 px en botones principales/chips.
- **Pendiente real:** auditoría manual con lector de pantalla y foco de teclado en dispositivo/web;
  contraste verificado de forma puntual por diseño del tema pero sin informe automatizado específico
  de C en esta PR.

## Aislamiento y seguridad

- Sin credenciales de otras participantes, sin llamadas reales a Supabase/Open-Meteo/LLM en tests ni
  en la captura.
- Los adaptadores reales (`api.ts`, `openMeteo.ts`, Edge Function) se prueban con `fetch`/proveedores
  simulados; no demuestran RLS/Auth/transacciones reales de Supabase.
- El guardado de uso rechaza IDs/keys inválidas antes de llamar al puerto; el reemplazo valida
  pertenencia/categoría/estado en lógica pura y en RPC SQL.

## Comandos reproducibles

```sh
npm run test:domain-c     # contrato, modelos, pantalla, adapters, weather, DB PGlite
npm run test:contracts    # manifest 1.1 / contratos
npm run typecheck
npm run lint
npm run check:project
npm run check:migrations
npm run build:web         # export web fixture usado para capturas

# Capturas/clip (Playwright, requiere chromium instalado)
npx playwright install chromium
# servir dist/ y capturar con Playwright (script ad-hoc usado en esta entrega; ver nota abajo)
```

Nota de captura: se usó un script Node local ad-hoc con `@playwright/test` + servidor HTTP estático
sobre `dist/` para navegar `/today`, `/what-to-wear`, `/outfits/suggestions?occasion=casual&mood=comodo`
y `/outfits/demo-outfit-001` y exportar PNG + webm. Se eliminó el script temporal tras la ejecución
para no añadir tooling compartido fuera del alcance; el procedimiento queda documentado aquí.

## Resultados y pendientes para #83

Ejecutado en esta rama: `npm run test:domain-c`, `npm run test:contracts`, `npm run typecheck`,
`npm run lint`, `npm run check:project`, `npm run check:migrations`, `npm run build:web`.

Pendiente de integración real (no se declara aprobado por mocks/fixtures):

1. RLS/Auth/Storage reales con dos usuarias en Supabase (outfits, wear_events, RPC).
2. Cruce real con perfil/armario de A/B y Open-Meteo/LLM configurados.
3. Verificar en dispositivo el flujo completo y la accesibilidad con lector de pantalla.
4. Sustituir clip web fixture por clip/dispositivo definitivo cuando el montaje #82 lo requiera;
   datos reales comunes y recorrido integrado se validan en #83.
