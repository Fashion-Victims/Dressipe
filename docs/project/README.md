# Plan de trabajo y seguimiento

Instantánea de [GitHub Projects](https://github.com/orgs/Fashion-Victims/projects/1) verificada el 2026-12-16T10:13:13.262651+00:00.

**52 h estimadas por participante, 70 subtareas y 208 h**. US-00.1 (#2) y US-00.2 (#3) quedan fuera de ese total; su contenido se conservó. El equipo las completó al integrar la base Expo. La historia #1 de base compartida está terminada.

- [Reparto y autonomía](PLAN.md).
- [Calidad, contratos, demo y referencias](quality/README.md).
- [Contratos ejecutables](../../contracts/README.md).

La exportación contiene 91 issues, 15 campos y 4 vistas. Los estados reflejan el trabajo real. Hay 16 subtareas de Fabiana y tres historias D terminadas (19 tarjetas en Done), incluida calidad #93. Las entregas D están en las PR #95, #117, #118 y #119; las PR #126 y #132 amplían la validación alojada, tryons y la conexión de sesión. Las previews y sus commits exactos se registran en docs/domain-d/RELEASE.md. Siguen abiertos #83 (integración/entrega) y las historias compartidas #74/#79. Se conservan las 52 h por participante. La fuente vigente es GitHub; [manifest.json](data/manifest.json) identifica la fecha de esta copia.

| Issue | Título | Responsable | Estimación | Ejecución |
| --- | --- | --- | ---: | --- |
| [#1](issues/1.md) | US-00 Base compartida del proyecto | cdecaprio, nagicome03, elenaalmansacampos, fabileoruf |  |  |
| [#2](issues/2.md) | US-00.1 Repo, ramas main/dev protegidas, plantillas de PR/issue y CI de lint | nagicome03 |  |  |
| [#3](issues/3.md) | US-00.2 Expo + TypeScript + Expo Router + NativeWind; 16 rutas placeholder, tab bar y acceso a Perfil | nagicome03 |  |  |
| [#4](issues/4.md) | US-00.3 Tema y UI base accesible: tokens, foco, contraste y estados | elenaalmansacampos | 6 | Autónoma |
| [#5](issues/5.md) | US-00.4 Pipeline reproducible de preview APK/web con fixture app (sin esperar módulos) | fabileoruf | 2 | Autónoma |
| [#6](issues/6.md) | US-00.5 Bootstrap Supabase, entorno local y migraciones base; cada dominio mantiene sus tablas | cdecaprio | 5 | Autónoma |
| [#7](issues/7.md) | US-00.6 Contratos 1.1, rutas canónicas y referencias Stitch/Devpost | cdecaprio | 2 | Autónoma |
| [#8](issues/8.md) | US-00.7 Infraestructura Edge Functions, adaptador IA y modo mock; adopción sin bloquear dominios | fabileoruf | 5 | Autónoma |
| [#9](issues/9.md) | US-01 Pantalla 1 · Bienvenida y login | nagicome03 |  |  |
| [#10](issues/10.md) | US-01.1 UI de bienvenida, login y registro | nagicome03 | 3 | Autónoma |
| [#11](issues/11.md) | US-01.2 Auth completa: registro, confirmación, recuperación, sesión y demo aislada | nagicome03 | 4 | Autónoma |
| [#12](issues/12.md) | US-01.3 Rutas auth/callback y reset-password, redirects y enlaces caducados | nagicome03 | 2 | Autónoma |
| [#13](issues/13.md) | US-02 Pantalla 2 · Tu estilo y ciudad | nagicome03 |  |  |
| [#14](issues/14.md) | US-02.1 UI de chips de estilo y buscador de ciudad | nagicome03 | 2 | Autónoma |
| [#15](issues/15.md) | US-02.2 Guardar style_tags y ciudad (lat/lon) en profiles | nagicome03 | 1 | Autónoma |
| [#16](issues/16.md) | US-03 Pantalla 3 · Foto de cuerpo y consentimiento | nagicome03 |  |  |
| [#17](issues/17.md) | US-03.1 UI de captura/galería con guía de pose y consentimiento 18+ | nagicome03 | 3 | Autónoma |
| [#18](issues/18.md) | US-03.2 Compresión ≤4 MB y subida a bucket privado; ruta guardada en profiles | nagicome03 | 2 | Autónoma |
| [#19](issues/19.md) | US-03.3 Estados vacío/error, reintentar y borrar foto | nagicome03 | 1 | Autónoma |
| [#20](issues/20.md) | US-12 Pantalla 12 · Try-on con Clothsy | nagicome03 |  |  |
| [#21](issues/21.md) | US-12.1 Edge Function tryon: POST /tryons con consent e Idempotency-Key, polling, tope 90 y modo mock | nagicome03 | 6 | Autónoma |
| [#22](issues/22.md) | US-12.2 Copiar resultado a storage y registrar en tabla tryons | nagicome03 | 2 | Autónoma |
| [#23](issues/23.md) | US-12.3 UI creando + resultado con swipe entre prendas, badge IA y hotspots | nagicome03 | 5 | Autónoma |
| [#24](issues/24.md) | US-12.4 Pastillas por prenda con estado rechazada (GARMENT_REJECTED) y reintentar | nagicome03 | 2 | Autónoma |
| [#25](issues/25.md) | US-12.5 Ocultar try-on en prendas no probables (campo tryonable de B) + aviso de caducidad 24 h | nagicome03 | 1 | Autónoma |
| [#26](issues/26.md) | US-12.6 Spike 'Whole outfit' encadenando prendas (máx. 2 créditos, tras flag; si falla, se oculta) | nagicome03 | 2 | Autónoma |
| [#27](issues/27.md) | US-05 Pantalla 5 · Mi armario | elenaalmansacampos |  |  |
| [#28](issues/28.md) | US-05.1 UI grid, filtros y búsqueda | elenaalmansacampos | 4 | Autónoma |
| [#29](issues/29.md) | US-05.2 Hook useGarments sobre Supabase (sustituye el mock) | elenaalmansacampos | 2 | Autónoma |
| [#30](issues/30.md) | US-05.3 Estados vacío, carga y error | elenaalmansacampos | 1 | Autónoma |
| [#31](issues/31.md) | US-06 Pantalla 6 · Añadir prenda | elenaalmansacampos |  |  |
| [#32](issues/32.md) | US-06.1 UI de captura, galería y recorte | elenaalmansacampos | 5 | Autónoma |
| [#33](issues/33.md) | US-06.2 Compresión, subida a storage y alta de garment pendiente | elenaalmansacampos | 3 | Autónoma |
| [#34](issues/34.md) | US-06.3 Pantalla 'analizando' y errores de subida | elenaalmansacampos | 1 | Autónoma |
| [#35](issues/35.md) | US-07 Pantalla 7 · Etiquetas IA | elenaalmansacampos |  |  |
| [#36](issues/36.md) | US-07.1 Edge Function tag-garment: visión → JSON validado (incluye tryonable) | elenaalmansacampos | 4 | Autónoma |
| [#37](issues/37.md) | US-07.2 Prompt probado con 10 prendas reales + fallback manual | elenaalmansacampos | 2 | Autónoma |
| [#38](issues/38.md) | US-07.3 UI revisar/editar etiquetas y guardar | elenaalmansacampos | 3 | Autónoma |
| [#39](issues/39.md) | US-08 Pantalla 8 · Detalle de prenda | elenaalmansacampos |  |  |
| [#40](issues/40.md) | US-08.1 UI detalle, editar y borrar | elenaalmansacampos | 4 | Autónoma |
| [#41](issues/41.md) | US-08.2 Lectura autónoma del historial de uso y prendas archivadas | elenaalmansacampos | 2 | Autónoma |
| [#42](issues/42.md) | US-04 Pantalla 4 · Hoy | cdecaprio |  |  |
| [#43](issues/43.md) | US-04.1 UI bento de Hoy | cdecaprio | 4 | Autónoma |
| [#44](issues/44.md) | US-04.2 src/lib/weather: geocoding + tiempo Open-Meteo (lo usa también A) | cdecaprio | 4 | Autónoma |
| [#45](issues/45.md) | US-04.3 Estados vacío y sin ciudad | cdecaprio | 1 | Autónoma |
| [#46](issues/46.md) | US-09 Pantalla 9 · ¿Qué me pongo? | cdecaprio |  |  |
| [#47](issues/47.md) | US-09.1 UI de ocasión y tiempo | cdecaprio | 3 | Autónoma |
| [#48](issues/48.md) | US-09.2 Validación de prendas mínimas por categoría | cdecaprio | 1 | Autónoma |
| [#49](issues/49.md) | US-10 Pantalla 10 · 3 propuestas | cdecaprio |  |  |
| [#50](issues/50.md) | US-10.1 Edge Function suggest-outfits: LLM con armario + ocasión + tiempo → JSON validado | cdecaprio | 5 | Autónoma |
| [#51](issues/51.md) | US-10.2 Persistencia de outfits y eventos de uso inmutables | cdecaprio | 4 | Autónoma |
| [#52](issues/52.md) | US-10.3 UI 3 tarjetas, regenerar y carga | cdecaprio | 3 | Autónoma |
| [#53](issues/53.md) | US-10.4 Estados de error y armario insuficiente | cdecaprio | 1 | Autónoma |
| [#54](issues/54.md) | US-11 Pantalla 11 · Detalle de outfit | cdecaprio |  |  |
| [#55](issues/55.md) | US-11.1 UI detalle y cambio de prenda | cdecaprio | 3 | Autónoma |
| [#56](issues/56.md) | US-11.2 Registro idempotente de uso y navegación Probar/Guardar | cdecaprio | 3 | Autónoma |
| [#57](issues/57.md) | US-13 Pantalla 13 · Inspiración | fabileoruf |  |  |
| [#58](issues/58.md) | US-13.1 UI pegar link / subir captura | fabileoruf | 3 | Autónoma |
| [#59](issues/59.md) | US-13.2 Edge Function analyze-pin: visión → prendas del look | fabileoruf | 4 | Autónoma |
| [#60](issues/60.md) | US-13.3 Importación HTTPS segura de og:image y fallback de captura | fabileoruf | 4 | Autónoma |
| [#61](issues/61.md) | US-14 Pantalla 14 · Tu versión | fabileoruf |  |  |
| [#62](issues/62.md) | US-14.1 Matching prendas del pin ↔ armario (LLM) → outfit propio | fabileoruf | 4 | Autónoma |
| [#63](issues/63.md) | US-14.2 UI comparación, cambiar prenda, Probar/Guardar | fabileoruf | 3 | Autónoma |
| [#64](issues/64.md) | US-14.3 Estado sin coincidencias | fabileoruf | 1 | Autónoma |
| [#65](issues/65.md) | US-15 Pantalla 15 · Lookbook | fabileoruf |  |  |
| [#66](issues/66.md) | US-15.1 Ruta /lookbook/save y SaveLookSheet mediante contrato público | fabileoruf | 3 | Autónoma |
| [#67](issues/67.md) | US-15.2 UI grid de looks, detalle y estado vacío | fabileoruf | 3 | Autónoma |
| [#68](issues/68.md) | US-15.3 Compartir nativo y web con descarga alternativa | fabileoruf | 3 | Autónoma |
| [#69](issues/69.md) | US-15.4 Tabla looks + imágenes en storage | fabileoruf | 1 | Autónoma |
| [#70](issues/70.md) | US-16 Pantalla 16 · Perfil y privacidad | nagicome03 |  |  |
| [#71](issues/71.md) | US-16.1 UI de perfil | nagicome03 | 2 | Autónoma |
| [#72](issues/72.md) | US-16.2 Borrado reintentable de Auth, BD y storage; cierre de sesión | nagicome03 | 3 | Autónoma |
| [#73](issues/73.md) | US-16.3 Texto de privacidad | nagicome03 | 1 | Autónoma |
| [#74](issues/74.md) | US-17 Calidad por dominio, integración temprana y paquetes demo | fabileoruf |  |  |
| [#75](issues/75.md) | US-17.1 Fixtures B, ~25 prendas reales, revisión y paquete demo del armario | elenaalmansacampos | 5 | Autónoma |
| [#76](issues/76.md) | US-17.2 Fixtures A, foto y try-ons demo, revisión y paquete visual de acceso/perfil/try-on | nagicome03 | 3 | Autónoma |
| [#77](issues/77.md) | US-17.3 Fixtures C, outfits demo, revisión y clip de tiempo/outfits | cdecaprio | 2 | Autónoma |
| [#78](issues/78.md) | US-17.4 Fixtures D, inspiración y looks demo, revisión y clip del dominio | fabileoruf | 2 | Autónoma |
| [#79](issues/79.md) | US-18 Entrega: preparación autónoma y validación final compartida | fabileoruf |  |  |
| [#80](issues/80.md) | US-18.1 Herramienta y manifiesto de capturas por dominio; montaje visual con fixtures | fabileoruf | 2 | Autónoma |
| [#81](issues/81.md) | US-18.2 README en inglés reproducible desde modo demo y contratos | elenaalmansacampos | 3 | Autónoma |
| [#82](issues/82.md) | US-18.3 Vídeo demo de 1–3 min: guion y montaje modular con clips por dominio | cdecaprio | 4 | Integración de medios |
| [#83](issues/83.md) | US-18.4 Coordinación de integración temprana, validación y publicación final | fabileoruf | 5 | Integración final |
| [#84](issues/84.md) | US-00.8 Kit A: contratos v1.1, fixtures y pruebas aisladas de acceso, perfil y try-on | nagicome03 | 3 | Autónoma |
| [#85](issues/85.md) | US-00.9 Kit B: contratos v1.1, fixtures y pruebas aisladas de armario y prendas | elenaalmansacampos | 3 | Autónoma |
| [#86](issues/86.md) | US-00.10 Kit C: contratos v1.1, fixtures y pruebas aisladas de tiempo y outfits | cdecaprio | 3 | Autónoma |
| [#87](issues/87.md) | US-00.11 Kit D: contratos v1.1, fixtures y pruebas aisladas de inspiración, lookbook y empaquetado | fabileoruf | 3 | Autónoma |
| [#90](issues/90.md) | US-17.5 Calidad A: contratos, seguridad, accesibilidad y evidencia temprana | nagicome03 | 4 | Autónoma |
| [#91](issues/91.md) | US-17.6 Calidad B: contratos, seguridad, accesibilidad y evidencia temprana | elenaalmansacampos | 4 | Autónoma |
| [#92](issues/92.md) | US-17.7 Calidad C: contratos, seguridad, accesibilidad y evidencia temprana | cdecaprio | 4 | Autónoma |
| [#93](issues/93.md) | US-17.8 Calidad D: contratos, seguridad, accesibilidad y evidencia temprana | fabileoruf | 4 | Autónoma |
