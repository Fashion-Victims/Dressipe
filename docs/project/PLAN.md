# Reorganización aplicada — trabajo autónomo y carga equilibrada

**Estado: aplicada y verificada en GitHub.** Se actualizaron 81 issues y se crearon cuatro kits de trabajo autónomo. US-00.1 (#2) y US-00.2 se conservaron sin cambios. Las horas y el modo de ejecución están registrados en los campos «Estimación (h)» y «Ejecución» del Projects.

## Reparto aplicado

| Bloque | Responsable | Subtareas | Horas estimadas |
| --- | --- | ---: | ---: |
| A | @nagicome03 | 19 | 42 h |
| B | @elenaalmansacampos | 15 | 42 h |
| C | @cdecaprio | 16 | 42 h |
| D | @fabileoruf | 16 | 42 h |

**Total: 66 subtareas y 168 h estimadas**, sin sumar las historias madre ni las 6 h de US-00.1/US-00.2. La igualdad se mide por esfuerzo estimado, no por cantidad de tarjetas. Las horas son estimaciones, no una garantía de duración real.

## Cambios de responsabilidad

- Perfil y privacidad (US-16, #70–#73) pasa a A, junto con acceso, onboarding y foto corporal.
- Pipeline de preview US-00.4 (#5) y herramientas de capturas US-18.1 (#80) pasan a D.
- Cada dominio produce sus propios contratos, mocks, fixtures, capturas y clip. Se crean cuatro kits US-00.8–US-00.11, de 2 h por participante.
- US-00.6 (#7) queda en 1 h: documentar el índice de contratos, sin desarrollar todos los hooks/mocks para el resto.
- US-17.1 (#75) pasa de 4 a 5 h y US-17.2 (#76) de 2 a 3 h para incluir revisión y paquete visual propios. US-18.3 (#82) pasa de 5 a 4 h al recibir clips ya grabados y una herramienta de composición.
- Cada subtarea tiene una responsable, rama propia, entrega verificable y pruebas con servicios ajenos simulados. Cada módulo implementa su lógica real; no se considera terminado solo por mostrar mocks.

## Integraciones compartidas imprescindibles

- #82: el guion y montaje empiezan con clips de ejemplo; solo su versión definitiva necesita los cuatro paquetes reales #75–#78.
- #83: se prepara desde el inicio con fixtures; el cierre y publicación requieren recorridos reales, datos demo coherentes, medios definitivos y APK/web verificados.
- No se crean bloqueos cruzados entre las demás subtareas. Las interfaces y fixtures permiten ejecutar su alcance aislado; los kits y tareas del mismo dominio se ordenan por su responsable.
- El spike opcional #26 no bloquea la publicación.

## Lista de subtareas

| Issue | Entrega | Responsable | Horas |
| --- | --- | --- | ---: |
| [#4](https://github.com/Fashion-Victims/Dressipe/issues/4) | US-00.3 Tema (Aqua Splash + Pool Party, tipografía, radios) y UI base: Button, Card bento, Pill de estado, EmptyState, ErrorState, Skeleton, badge 'Hecho con IA' | @elenaalmansacampos | 5 |
| [#5](https://github.com/Fashion-Victims/Dressipe/issues/5) | US-00.4 Pipeline reproducible de preview APK/web con fixture app (sin esperar módulos) | @fabileoruf | 2 |
| [#6](https://github.com/Fashion-Victims/Dressipe/issues/6) | US-00.5 Bootstrap Supabase, entorno local y migraciones base; cada dominio mantiene sus tablas | @cdecaprio | 5 |
| [#7](https://github.com/Fashion-Victims/Dressipe/issues/7) | US-00.6 Índice de contratos v1, rutas y propiedad de datos; implementación distribuida por dominio | @cdecaprio | 1 |
| [#8](https://github.com/Fashion-Victims/Dressipe/issues/8) | US-00.7 Infraestructura Edge Functions, adaptador IA y modo mock; adopción sin bloquear dominios | @fabileoruf | 5 |
| [#10](https://github.com/Fashion-Victims/Dressipe/issues/10) | US-01.1 UI de bienvenida, login y registro | @nagicome03 | 3 |
| [#11](https://github.com/Fashion-Victims/Dressipe/issues/11) | US-01.2 Auth Supabase: sign in/up, sesión persistente y acceso demo | @nagicome03 | 2 |
| [#12](https://github.com/Fashion-Victims/Dressipe/issues/12) | US-01.3 Redirección onboarding/Hoy y estados de error | @nagicome03 | 1 |
| [#14](https://github.com/Fashion-Victims/Dressipe/issues/14) | US-02.1 UI de chips de estilo y buscador de ciudad | @nagicome03 | 2 |
| [#15](https://github.com/Fashion-Victims/Dressipe/issues/15) | US-02.2 Guardar style_tags y ciudad (lat/lon) en profiles | @nagicome03 | 1 |
| [#17](https://github.com/Fashion-Victims/Dressipe/issues/17) | US-03.1 UI de captura/galería con guía de pose y consentimiento 18+ | @nagicome03 | 3 |
| [#18](https://github.com/Fashion-Victims/Dressipe/issues/18) | US-03.2 Compresión ≤4 MB y subida a bucket privado; ruta guardada en profiles | @nagicome03 | 2 |
| [#19](https://github.com/Fashion-Victims/Dressipe/issues/19) | US-03.3 Estados vacío/error, reintentar y borrar foto | @nagicome03 | 1 |
| [#21](https://github.com/Fashion-Victims/Dressipe/issues/21) | US-12.1 Edge Function tryon: POST /tryons con consent e Idempotency-Key, polling, tope 90 y modo mock | @nagicome03 | 5 |
| [#22](https://github.com/Fashion-Victims/Dressipe/issues/22) | US-12.2 Copiar resultado a storage y registrar en tabla tryons | @nagicome03 | 2 |
| [#23](https://github.com/Fashion-Victims/Dressipe/issues/23) | US-12.3 UI creando + resultado con swipe entre prendas, badge IA y hotspots | @nagicome03 | 5 |
| [#24](https://github.com/Fashion-Victims/Dressipe/issues/24) | US-12.4 Pastillas por prenda con estado rechazada (GARMENT_REJECTED) y reintentar | @nagicome03 | 2 |
| [#25](https://github.com/Fashion-Victims/Dressipe/issues/25) | US-12.5 Ocultar try-on en prendas no probables (campo tryonable de B) + aviso de caducidad 24 h | @nagicome03 | 1 |
| [#26](https://github.com/Fashion-Victims/Dressipe/issues/26) | US-12.6 Spike 'Whole outfit' encadenando prendas (máx. 2 créditos, tras flag; si falla, se oculta) | @nagicome03 | 2 |
| [#28](https://github.com/Fashion-Victims/Dressipe/issues/28) | US-05.1 UI grid, filtros y búsqueda | @elenaalmansacampos | 4 |
| [#29](https://github.com/Fashion-Victims/Dressipe/issues/29) | US-05.2 Hook useGarments sobre Supabase (sustituye el mock) | @elenaalmansacampos | 2 |
| [#30](https://github.com/Fashion-Victims/Dressipe/issues/30) | US-05.3 Estados vacío, carga y error | @elenaalmansacampos | 1 |
| [#32](https://github.com/Fashion-Victims/Dressipe/issues/32) | US-06.1 UI de captura, galería y recorte | @elenaalmansacampos | 4 |
| [#33](https://github.com/Fashion-Victims/Dressipe/issues/33) | US-06.2 Compresión, subida a storage y alta de garment pendiente | @elenaalmansacampos | 2 |
| [#34](https://github.com/Fashion-Victims/Dressipe/issues/34) | US-06.3 Pantalla 'analizando' y errores de subida | @elenaalmansacampos | 1 |
| [#36](https://github.com/Fashion-Victims/Dressipe/issues/36) | US-07.1 Edge Function tag-garment: visión → JSON validado (incluye tryonable) | @elenaalmansacampos | 4 |
| [#37](https://github.com/Fashion-Victims/Dressipe/issues/37) | US-07.2 Prompt probado con 10 prendas reales + fallback manual | @elenaalmansacampos | 2 |
| [#38](https://github.com/Fashion-Victims/Dressipe/issues/38) | US-07.3 UI revisar/editar etiquetas y guardar | @elenaalmansacampos | 3 |
| [#40](https://github.com/Fashion-Victims/Dressipe/issues/40) | US-08.1 UI detalle, editar y borrar | @elenaalmansacampos | 3 |
| [#41](https://github.com/Fashion-Victims/Dressipe/issues/41) | US-08.2 Lectura autónoma de outfits por prenda y usos mediante contrato, sin importar hooks de C | @elenaalmansacampos | 1 |
| [#43](https://github.com/Fashion-Victims/Dressipe/issues/43) | US-04.1 UI bento de Hoy | @cdecaprio | 4 |
| [#44](https://github.com/Fashion-Victims/Dressipe/issues/44) | US-04.2 src/lib/weather: geocoding + tiempo Open-Meteo (lo usa también A) | @cdecaprio | 3 |
| [#45](https://github.com/Fashion-Victims/Dressipe/issues/45) | US-04.3 Estados vacío y sin ciudad | @cdecaprio | 1 |
| [#47](https://github.com/Fashion-Victims/Dressipe/issues/47) | US-09.1 UI de ocasión y tiempo | @cdecaprio | 3 |
| [#48](https://github.com/Fashion-Victims/Dressipe/issues/48) | US-09.2 Validación de prendas mínimas por categoría | @cdecaprio | 1 |
| [#50](https://github.com/Fashion-Victims/Dressipe/issues/50) | US-10.1 Edge Function suggest-outfits: LLM con armario + ocasión + tiempo → JSON validado | @cdecaprio | 5 |
| [#51](https://github.com/Fashion-Victims/Dressipe/issues/51) | US-10.2 Guardar outfits y outfit_items | @cdecaprio | 2 |
| [#52](https://github.com/Fashion-Victims/Dressipe/issues/52) | US-10.3 UI 3 tarjetas, regenerar y carga | @cdecaprio | 3 |
| [#53](https://github.com/Fashion-Victims/Dressipe/issues/53) | US-10.4 Estados de error y armario insuficiente | @cdecaprio | 1 |
| [#55](https://github.com/Fashion-Victims/Dressipe/issues/55) | US-11.1 UI detalle y cambio de prenda | @cdecaprio | 3 |
| [#56](https://github.com/Fashion-Victims/Dressipe/issues/56) | US-11.2 Acciones Probar, Guardar y 'Me lo he puesto' | @cdecaprio | 2 |
| [#58](https://github.com/Fashion-Victims/Dressipe/issues/58) | US-13.1 UI pegar link / subir captura | @fabileoruf | 3 |
| [#59](https://github.com/Fashion-Victims/Dressipe/issues/59) | US-13.2 Edge Function analyze-pin: visión → prendas del look | @fabileoruf | 4 |
| [#60](https://github.com/Fashion-Victims/Dressipe/issues/60) | US-13.3 Obtener og:image del link en servidor + fallback captura | @fabileoruf | 2 |
| [#62](https://github.com/Fashion-Victims/Dressipe/issues/62) | US-14.1 Matching prendas del pin ↔ armario (LLM) → outfit propio | @fabileoruf | 4 |
| [#63](https://github.com/Fashion-Victims/Dressipe/issues/63) | US-14.2 UI comparación, cambiar prenda, Probar/Guardar | @fabileoruf | 3 |
| [#64](https://github.com/Fashion-Victims/Dressipe/issues/64) | US-14.3 Estado sin coincidencias | @fabileoruf | 1 |
| [#66](https://github.com/Fashion-Victims/Dressipe/issues/66) | US-15.1 Hoja SaveLookSheet exportada en features/lookbook (hacer primero) | @fabileoruf | 3 |
| [#67](https://github.com/Fashion-Victims/Dressipe/issues/67) | US-15.2 UI grid de looks, detalle y estado vacío | @fabileoruf | 3 |
| [#68](https://github.com/Fashion-Victims/Dressipe/issues/68) | US-15.3 Descargar y compartir (expo-sharing, media library) | @fabileoruf | 2 |
| [#69](https://github.com/Fashion-Victims/Dressipe/issues/69) | US-15.4 Tabla looks + imágenes en storage | @fabileoruf | 1 |
| [#71](https://github.com/Fashion-Victims/Dressipe/issues/71) | US-16.1 UI de perfil | @nagicome03 | 2 |
| [#72](https://github.com/Fashion-Victims/Dressipe/issues/72) | US-16.2 Edge Function delete-account (BD + storage) y cerrar sesión | @nagicome03 | 2 |
| [#73](https://github.com/Fashion-Victims/Dressipe/issues/73) | US-16.3 Texto de privacidad | @nagicome03 | 1 |
| [#75](https://github.com/Fashion-Victims/Dressipe/issues/75) | US-17.1 Fixtures B, ~25 prendas reales, revisión y paquete demo del armario | @elenaalmansacampos | 5 |
| [#76](https://github.com/Fashion-Victims/Dressipe/issues/76) | US-17.2 Fixtures A, foto y try-ons demo, revisión y paquete visual de acceso/perfil/try-on | @nagicome03 | 3 |
| [#77](https://github.com/Fashion-Victims/Dressipe/issues/77) | US-17.3 Fixtures C, outfits demo, revisión y clip de tiempo/outfits | @cdecaprio | 2 |
| [#78](https://github.com/Fashion-Victims/Dressipe/issues/78) | US-17.4 Fixtures D, inspiración y looks demo, revisión y clip del dominio | @fabileoruf | 2 |
| [#80](https://github.com/Fashion-Victims/Dressipe/issues/80) | US-18.1 Herramienta y manifiesto de capturas por dominio; montaje visual con fixtures | @fabileoruf | 2 |
| [#81](https://github.com/Fashion-Victims/Dressipe/issues/81) | US-18.2 README en inglés reproducible desde modo demo y contratos | @elenaalmansacampos | 3 |
| [#82](https://github.com/Fashion-Victims/Dressipe/issues/82) | US-18.3 Vídeo demo de 1–3 min: guion y montaje modular con clips por dominio | @cdecaprio | 4 |
| [#83](https://github.com/Fashion-Victims/Dressipe/issues/83) | US-18.4 Texto Devpost, integración real y publicación final APK/web | @fabileoruf | 3 |
| [#84](https://github.com/Fashion-Victims/Dressipe/issues/84) | US-00.8 Kit A: contratos v1, fixtures y pruebas aisladas de acceso, perfil y try-on | @nagicome03 | 2 |
| [#85](https://github.com/Fashion-Victims/Dressipe/issues/85) | US-00.9 Kit B: contratos v1, fixtures y pruebas aisladas de armario y prendas | @elenaalmansacampos | 2 |
| [#86](https://github.com/Fashion-Victims/Dressipe/issues/86) | US-00.10 Kit C: contratos v1, fixtures y pruebas aisladas de tiempo y outfits | @cdecaprio | 2 |
| [#87](https://github.com/Fashion-Victims/Dressipe/issues/87) | US-00.11 Kit D: contratos v1, fixtures y pruebas aisladas de inspiración, lookbook y empaquetado | @fabileoruf | 2 |

## Acuerdo de trabajo autónomo v1

Acuerdo publicado en [US-00](https://github.com/Fashion-Victims/Dressipe/issues/1).

Se mantienen US-00.1 (#2) y US-00.2 (#3) sin cambios. Son la base inicial excluida del reparto. El resto suma **168 h estimadas: 42 h por participante**, sin sumar dos veces historias y subtareas. Las estimaciones incluyen desarrollo, pruebas propias y corrección de defectos del alcance; se revisan con evidencia si cambia el alcance, sin declarar igualdad real de esfuerzo garantizada.

| Bloque | Responsable | Propiedad |
| --- | --- | --- |
| A | @nagicome03 | profiles y tryons; sesión, consentimiento, foto corporal, perfil y prueba virtual |
| B | @elenaalmansacampos | garments y sus imágenes; captura, edición, etiquetas, tryonable y lectura de usos/outfits por prenda |
| C | @cdecaprio | outfits y outfit_items; geocoding, tiempo, ocasiones, propuestas y registro de uso |
| D | @fabileoruf | inspirations y looks; análisis de imágenes, matching, guardado, compartir y automatización de empaquetado |

### Datos e interfaces públicas
Los identificadores son strings opacos; fechas ISO 8601 UTC. Datos de una usuaria siempre llevan userId. Las imágenes se referencian por rutas privadas de storage; URLs firmadas se generan al leer, no se usan como identidad permanente. Los siguientes son los formatos mínimos acordados, no una dependencia de código pendiente de otra participante:
- CityRef: {name, latitude, longitude, countryCode?}.
- ProfileRef (A): {id, userId, styleTags: string[], city: CityRef|null, bodyPhotoPath: string|null, consent: {acceptedAt, version, adultConfirmed}|null}.
- GarmentRef (B): {id, userId, imagePath, category, colors: string[], seasons: string[], styleTags: string[], tryonable: boolean, status: 'pending'|'ready'|'error'}. Categorías: top, bottom, dress, outerwear, shoes, bag, accessory.
- WeatherRef (C): {city: CityRef, observedAt, temperatureC, precipitationMm, weatherCode}.
- OutfitRef (C): {id, userId, garmentIds: string[], occasion, explanation, wornCount: number}. OutfitDraft omite id y puede guardarse mediante el puerto de C.
- TryonRequest (A): {outfitId?, garmentIds: string[]}; A recupera su propia foto y consentimiento. TryonRef: {id, userId, garmentId, outfitId?, status: 'pending'|'processing'|'ready'|'rejected'|'error', imagePath?, errorCode?}.
- SaveLookRequest (D): {outfitId?, garmentIds: string[], imagePaths: string[], suggestedName?}. LookRef: {id, userId, name, outfitId?, garmentIds, imagePaths}.
- Resultado asíncrono: {ok: true, data} o {ok: false, error: {code, message, retryable}}; incluir loading, vacío, error y éxito en los kits.
- A produce signIn/signUp/signOut, getProfile/updateProfile, uploadBodyPhoto/deleteBodyPhoto, createTryon/getTryon, deleteAccount.
- B produce listGarments/getGarment/createGarment/updateGarment/deleteGarment, tagGarment, listOutfitsByGarment; la lectura de outfits consume el esquema público de C mediante un adaptador propio.
- C produce searchCities/getWeather, suggestOutfits/getOutfit/saveOutfit/replaceGarment, listOutfitsByGarment, markOutfitWorn.
- D produce analyzeInspiration/matchInspiration, saveLook/listLooks/getLook, downloadLook/shareLook.
- Rutas de cruce: /tryon/[id] (A), /lookbook/save (D), /outfit/[id] (C), /garment/[id] (B). Cada dominio instala receptores de prueba compatibles en su arnés local; no se importan componentes internos de otro dominio.
- Fixtures: usuario demo-user-001; prendas demo-garment-top-001 y demo-garment-bottom-001; outfit demo-outfit-001. Cada participante crea sus propias imágenes de prueba válidas; no espera assets de otra. Los fixtures sintéticos no consumen créditos IA.

### Firmas mínimas para cruces entre dominios
Todas devuelven Promise<Result<T>> con el formato ok/data/error anterior. Los campos opcionales usan ?.
- searchCities(query: string) → CityRef[]; getWeather(city: CityRef) → WeatherRef.
- listGarments(filter?: {category?, colors?, seasons?, query?}) → GarmentRef[]; getGarment(id: string) → GarmentRef.
- getOutfit(id: string) → OutfitRef; saveOutfit(draft: OutfitDraft) → OutfitRef; listOutfitsByGarment(garmentId: string) → OutfitRef[].
- markOutfitWorn(outfitId: string) → OutfitRef actualizado; el contador de una prenda se obtiene sumando wornCount de los outfits que la incluyen, sin que C escriba garments.
- createTryon(request: TryonRequest) → TryonRef[]; getTryon(id: string) → TryonRef.
- saveLook(request: SaveLookRequest & {name: string}) → LookRef; listLooks() → LookRef[].
- A conserva auth/perfil; las demás funciones obtienen userId del contexto autenticado inyectado. En pruebas, el contexto viene del fixture; nunca aceptar un userId arbitrario del cliente como autorización.
- Persistencia común: claves id/user_id; garments.tryonable; outfit_items(outfit_id, garment_id); outfits.worn_count; profiles.style_tags/city/body_photo_path/consent. Los adaptadores convierten snake_case de BD a camelCase del contrato.
- Buckets privados por dominio: body-photos y tryon-images (A), garment-images (B), inspiration-images y look-images (D). Cada dominio implementa su RLS y borrado. delete-account de A cubre profiles, garments, outfits, outfit_items, inspirations, looks, tryons y estos buckets; el borrado cruzado real se verifica en #83.

### Límites de propiedad
- A: profiles/tryons y sus buckets; B: garments y sus imágenes; C: outfits/outfit_items; D: inspirations/looks y sus imágenes. Cada dominio entrega sus migraciones y RLS en archivos con prefijo de bloque y timestamp único.
- C solo prepara bootstrap Supabase en #6: no escribe todas las tablas, hooks y mocks de las demás. #7 es documentación del acuerdo (1 h), no una puerta que deba terminar primero.
- Los componentes de #4 y el helper de #8 se adoptan mediante adaptadores compatibles; las pruebas propias no requieren que estén implementados.
- Cada kit US-00.8–US-00.11 incluye contratos y dobles de los servicios ajenos que consume, fixtures, un arnés de prueba y guía para arrancar sin credenciales compartidas.
- Mock significa simular dependencias ajenas/proveedores; cada tarea sí debe implementar su lógica real y su adaptador cuando corresponda. No cerrar una funcionalidad porque solo exista una pantalla estática con fixtures.
- Pruebas locales pueden construir datos/tablas de fixture en un entorno desechable; nunca desplegar migraciones de prueba sobre tablas de otro dominio.
- Los cambios de contrato v1 deben ser aditivos o versionados, con adaptador de compatibilidad; no imponer un cambio incompatible que paralice a otras.

### Entrega por dominio e integración
- Cada subtarea usa su propia rama y PR hacia dev; no compartir una rama de US-00, US-17 o US-18 entre participantes.
- Cada entrega incluye prueba ejecutable con dependencias simuladas, errores, permisos y documentación de su interfaz.
- US-17 genera cuatro paquetes independientes: A pantallas 1–3, 12, 16; B 5–8; C 4, 9–11; D 13–15. Manifiesto de medios: {domain, screenId, file, mode: 'fixture'|'real', contractVersion: 'v1'}. Capturas PNG y clip MP4 por dominio; nadie tiene que esperar un formato pendiente.
- #82 puede preparar y verificar el montaje con clips de ejemplo. Su versión pública final necesita los clips reales de #75–#78: es una dependencia de entrega inevitable, no del inicio del trabajo.
- #83 prepara publicación y smoke tests con fixtures desde el inicio; solo su cierre y publicación requieren los módulos reales, medios finales y recorrido completo sin mocks.
- Las historias de funcionalidad se cierran cuando sus requisitos funcionan en el módulo con los servicios ajenos simulados y hay adaptador real; la validación cruzada se registra en #83.
