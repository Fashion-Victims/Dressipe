# Calidad y evidencia · Bloque B (US-17.6)

Revisión temprana del armario y prendas (pantallas 5–8) para los hitos F1 de #83. Las capturas se
generaron desde el build web `npm run build:web` en modo demo, sin credenciales ni llamadas de IA,
con Chrome headless a 500 px de ancho y altura 1100–1500 px.

Referencia visual: [Stitch oficial](https://stitch.google.com/projects/7502021487195168571)
(export local `stitch_dressipe_sustainable_wardrobe_app/`, pantallas `my_closet`, `add_item`,
`add_item_analysing`, `review_tags`, `garment_detail`). Design system: `dressipe_design_system.md`.

## Capturas

| Pantalla           | Imagen                                       | Qué se comprueba                                                                                                                  |
| ------------------ | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 5 · Mi armario     | ![Mi armario](./screen-5-wardrobe.png)       | Grid 2 columnas, búsqueda, píldora «Filtros» como en Stitch, chips de categoría, conteo y tarjetas con foto, temporada y colores. |
| 5 · Filtros        | ![Filtros](./screen-5-filters.png)           | Panel de color y temporada bajo demanda; mantiene el armario despejado hasta que se necesita.                                     |
| 5 · Sin resultados | ![Sin resultados](./screen-5-no-results.png) | Búsqueda «zzz» → «0 de 24 prendas», mensaje comprensible y acción «Limpiar filtros». Estado distinto del armario vacío.           |
| 6 · Añadir prenda  | ![Añadir prenda](./screen-6-add.png)         | Guía de encuadre, límite de 4 MB anunciado, botones de cámara/galería y nota de web.                                              |
| 6 · Analizando     | ![Analizando](./screen-6-analyzing.png)      | Previsualización de la prenda, estado «Analizando tu prenda…», acciones revisar/cancelar.                                         |
| 7 · Etiquetas IA   | ![Etiquetas IA](./screen-7-tags.png)         | Badge «Hecho con IA», categoría/color/temporada/estilo editables, `Prueba virtual`, guardar y repetir foto.                       |
| 8 · Detalle        | ![Detalle](./screen-8-detail.png)            | Foto, etiquetas, «Usada 5 veces», última vez, outfits históricos y CTA para crear outfit.                                         |
| 8 · Gestión        | ![Gestión](./screen-8-manage.png)            | Confirmación con archivar (conserva historial) y eliminar definitivamente.                                                        |

## Paquete demo del armario (US-17.1)

- **25 fixtures sintéticos propios** con IDs estables (`demo-garment-*`), 24 visibles y 1 archivada,
  repartidos en 7 categorías; imágenes generadas por el equipo en `assets/wardrobe/`.
- **Seed en formato contrato** para la BD/adaptador: [`demo-garments.seed.json`](./demo-garments.seed.json).
  Las columnas `id` de tipo UUID necesitan un mapeo estable al importar (documentado en el propio JSON).
- **Manifiesto de medios** con las capturas de las pantallas 5–8:
  [`media-manifest.json`](./media-manifest.json) (`mode: fixture`, `contractVersion: v1.1`).
- **Clip demo:** [`walkthrough-b.mp4`](./walkthrough-b.mp4) (540×960, ~18 s), montado a partir de las
  capturas reales de la app web; `mode: fixture` en el manifiesto.
- **Pendiente real, no fabricado:** grabación en dispositivo y prueba de comprensión con una persona
  consentida. Sin evidencia de participantes reales no se declara aprobado.

## Comparación con Stitch y desviaciones

- Se mantienen paleta (Aqua Splash `#96CDD0`, charcoal `#1E2A2B`, superficies `#F6F7F5`/`#EBF5F5`),
  radios de tarjeta 28 px, chips tipo píldora, jerarquía de títulos y tono cálido.
- **Tipografía:** no se empaqueta Lato; se usa la sans del sistema. Desviación aceptada para el
  hackathon.
- **Cabecera:** Expo muestra la cabecera nativa de navegación y la pantalla añade su propio título.
  Se mantiene por seguridad del área superior en móvil.
- **Ancho:** el grid se limita a 2 columnas y 720 px de contenido en web; Stitch es mobile-first.
- **Filtros:** se adopta la píldora compacta «Filtros» de `my_closet`; color y temporada se despliegan
  en un panel para no ocupar el alto del mockup en la vista principal.
- **Cámara en web:** abre el selector de archivos (limitación de la plataforma); el recorte nativo
  funciona en Android/iOS.
- **Analizando:** la pantalla es persistente y ofrece «Revisar etiquetas»; no auto-avanza como el
  prototipo, para no saltar a una pantalla incompleta en demo.

## Accesibilidad

- Contraste WCAG calculado en `src/features/wardrobe/a11y.ts` y verificado en
  `tests/domain-b/a11y.test.mjs` (AA texto normal ≥ 4,5:1):

  | Combinación                 | Ratio |
  | --------------------------- | ----: |
  | `onPrimary` sobre `primary` |  8.40 |
  | `ink` sobre `card`          | 14.78 |
  | `muted` sobre `surface`     |  5.99 |
  | `muted` sobre `card`        |  6.44 |
  | `onPrimary` sobre `tint`    | 13.31 |
  | `error` sobre `errorBg`     |  5.78 |
  | `warning` sobre `warningBg` |  6.14 |

- Roles y etiquetas: botones con `accessibilityRole="button"` y `accessibilityLabel`; chips con
  `accessibilityState.selected`; encabezados con `accessibilityRole="header"`; errores con
  `accessibilityRole="alert"`; estados de carga con `accessibilityLiveRegion`.
- Objetivos táctiles: mínimo 44 px en chips e iconos, 48–52 px en botones principales.
- Prueba heurística automática sobre el código para roles/labels y tamaños. **No sustituye** una
  auditoría manual con lector de pantalla ni la prueba en dispositivo.

## Aislamiento, red lenta y permisos

`tests/domain-b/quality.test.mjs` (adaptador Supabase real con `fetch` simulado):

- Dos usuarias (`user-a`, `user-b`) solo ven sus filas; `get/update/delete` sobre prendas ajenas
  terminan en `NOT_FOUND`/`FORBIDDEN_ASSET`. Firmar o subir imágenes usa siempre el prefijo del
  usuario autenticado.
- Red lenta/abortada → `NETWORK` reintentable, nunca spinner infinito.
- Permisos de cámara/galería denegados → `PERMISSION_DENIED` con mensaje claro y sin reintento ciego.
- El kit puro cubre carga diferida y escenarios vacío/error (`npm run test:kit`).

## Adaptador real y contrato

- `tests/domain-b/api.test.mjs` ejercita el adaptador Supabase propio (PostgREST + Storage) con
  respuestas simuladas, incluidos 401/409/413, URLs firmadas y borrado de imagen + fila.
- `tests/domain-b/kit.test.mjs` demuestra productor/consumidor con `Result<T>` y que una pantalla
  cambia el mock por el adaptador real **sin cambiar código**.

## Resultados y pendientes para #83

Ejecutado en esta rama: `npm run test:contracts` (13), `npm run test:domain-b` (72), `npm run
test:kit` (7), `npm run lint`, `npm run typecheck` y `npm run build:web`. CI ejecuta ahora contratos
y dominio B en cada PR.

Pendiente de integración real (no se declara aprobado por mocks):

1. RLS, autenticación y URLs firmadas contra Supabase real (dos usuarias).
2. Edge Function `tag-garment` con proveedor de visión real y ajuste del prompt con 10 prendas.
3. Cámara, recorte y subida en Expo Go (Android/iOS).
4. Cross real armario → outfit → guardar → uso con C/D en los hitos de #83.
5. Auditoría manual con lector de pantalla y foco de teclado en web.
