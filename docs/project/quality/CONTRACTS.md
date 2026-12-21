# Acuerdo de integración 1.1

La versión 1.1 corrige rutas, preserva el historial de uso y hace explícitas las referencias de imágenes. [Manifest verificable](../../../contracts/manifest.json). El adaptador de compatibilidad mantiene los campos v1 mientras cada consumidor migra; no imponer cambios silenciosos que bloqueen a otra participante.

## Índice del manifest 1.1

El índice legible por máquina es [manifest.json](../../../contracts/manifest.json). El validador [index.mjs](../../../contracts/index.mjs) comprueba versión, rutas, propiedad, tipos, operaciones, firmas, referencias, fixtures y calendario; se ejecuta con:

```sh
node --test tests/contracts/index.test.mjs
```

Tipos acordados:

```text
CityRef = { name: string, latitude: number, longitude: number, countryCode?: string }
ProfileRef = { id: string, userId: string, styleTags: string[], city: CityRef | null, bodyPhotoPath: string | null, consent: { acceptedAt: string, version: string, adultConfirmed: boolean } | null, displayName?: string | null, avatarAsset?: AssetRef | null }
GarmentRef = { id: string, userId: string, imagePath: string, category: string, colors: string[], seasons: string[], styleTags: string[], tryonable: boolean, status: 'pending' | 'ready' | 'error' }
WeatherRef = { city: CityRef, observedAt: string, temperatureC: number, precipitationMm: number, weatherCode: string }
OutfitRef = { id: string, userId: string, garmentIds: string[], occasion: string, explanation: string, wornCount: number }
OutfitDraft = OutfitRef sin id; el userId se toma de la sesión
TryonRequest = { outfitId?: string, garmentIds: string[] }
TryonRef = { id: string, userId: string, garmentId: string, outfitId?: string, status: 'pending' | 'processing' | 'ready' | 'rejected' | 'error', imagePath?: string, errorCode?: string, garmentPoint?: { x: number, y: number } | null }
SaveLookRequest = { outfitId?: string, garmentIds: string[], imagePaths: string[], suggestedName?: string }
LookRef = { id: string, userId: string, name: string, outfitId?: string, garmentIds: string[], imagePaths: string[] }
AssetRef = { bucket: string, path: string }
Result = { ok: true, data: T } | { ok: false, error: { code: string, message: string, retryable: boolean } }
```

Operaciones publicadas por dominio:

- **A**: `signIn`, `signUp`, `signOut`, `getProfile`, `updateProfile`, `uploadBodyPhoto`, `deleteBodyPhoto`, `uploadAvatar`, `deleteAvatar`, `createTryon`, `getTryon`, `deleteAccount`.
- **B**: `listGarments`, `getGarment`, `createGarment`, `updateGarment`, `deleteGarment`, `tagGarment`, `listOutfitsByGarment`.
- **C**: `searchCities`, `getWeather`, `suggestOutfits`, `getOutfit`, `saveOutfit`, `replaceGarment`, `listOutfitsByGarment`, `markOutfitWorn`.
- **D**: `analyzeInspiration`, `matchInspiration`, `saveLook`, `listLooks`, `getLook`, `downloadLook`, `shareLook`.

Firmas mínimas acordadas; todas devuelven `Promise<Result<T>>`:

```text
searchCities(query: string) → CityRef[]
getWeather(city: CityRef) → WeatherRef
listGarments(filter?: { category?, colors?, seasons?, query? }) → GarmentRef[]
getGarment(id: string) → GarmentRef
getOutfit(id: string) → OutfitRef
saveOutfit(draft: OutfitDraft) → OutfitRef
listOutfitsByGarment(garmentId: string) → OutfitRef[]
markOutfitWorn(request: { outfitId: string, idempotencyKey: string }) → { outfit: OutfitRef, event: WearEvent, replayed: boolean }
createTryon(request: TryonRequest) → TryonRef[]
getTryon(id: string) → TryonRef
saveLook(request: SaveLookRequest & { name: string }) → LookRef
listLooks() → LookRef[]
```

Fixtures compartidos: `demo-user-001`, `demo-garment-top-001`, `demo-garment-bottom-001` y `demo-outfit-001`. Cada participante crea sus propias imágenes de prueba válidas; los fixtures sintéticos no consumen créditos de IA. Los tipos, hooks y mocks de cada dominio se implementan en sus propias rutas (`src/contracts/<dominio>` y `src/features/<dominio>`); este índice no sustituye esas implementaciones.

## Rutas y navegación

| Flujo | Ruta | Responsable | Identificador |
| --- | --- | --- | --- |
| Detalle de prenda | /garments/[id] | B | garmentId |
| Detalle de outfit | /outfits/[id] | C | outfitId |
| Probar outfit | /tryon/[id] | A | outfitId, no tryonId |
| Guardar look | /lookbook/save | D | SaveLookRequest en el adaptador de navegación |
| Confirmación de cuenta | /auth/callback | A | token/código validado por Supabase |
| Cambiar contraseña | /auth/reset-password | A | sesión de recuperación validada |

Las dos rutas en plural coinciden con la base Expo existente. D crea explícitamente la ruta de guardado en #66; A añade sus rutas de auth en #12. La base US-00.1/US-00.2 no se reescribe. El id del try-on selecciona un outfit propio; A verifica en servidor que sus garmentIds pertenecen a la usuaria. Un OutfitDraft de D se guarda por el puerto saveOutfit antes de navegar a esa ruta. Las pantallas no se importan entre dominios.

## Imágenes y datos compartidos

AssetRef = { bucket, path }; bucket debe pertenecer al inventario público de #1 y path no puede ser una URL ni un recorrido fuera del bucket. La autorización del asset se comprueba en servidor. Las URLs firmadas se generan al leer, caducan y no se guardan como identidad de una imagen. Los campos imagePath/imagePaths de v1 se adaptan al bucket de su dominio; los nuevos contratos pueden añadir asset/assets sin romper consumidores existentes.

Para Clothsy se usan archivos enviados desde el servidor o URLs HTTPS temporales controladas. Una imagen privada de otra usuaria jamás se convierte en pública para facilitar la integración. Los identificadores internos son opacos; los seeds que se ejecuten sobre columnas UUID usarán UUID válidos y estables.

## Historial de uso inmutable

C mantiene outfits, outfit_items, wear_events y wear_event_items. B mantiene garments y consume una lectura pública de estadísticas, sin escribir las tablas de C.

WearEvent = { id, userId, outfitId, garmentIds, occurredAt, idempotencyKey }. garmentIds es una instantánea del momento de vestir, no una consulta a la composición actual del outfit.

- markOutfitWorn({outfitId,idempotencyKey}) devuelve {outfit,event,replayed}; el servidor obtiene la usuaria de la sesión. La clave identifica una acción y se conserva en sus reintentos; una acción nueva obtiene otra clave.
- C valida pertenencia y piezas activas, toma la instantánea y escribe evento/items en una transacción.
- La BD exige una clave única por (user_id, idempotency_key). Una repetición idéntica devuelve el evento anterior; reutilizar la clave con otro contenido produce conflicto.
- El servidor resuelve primero una clave ya registrada: un reintento devuelve el evento original aunque después se haya editado el outfit. Cambiar el outfitId de esa acción produce conflicto. La referencia pura recibe la instantánea completa ya resuelta por el adaptador; no lee el outfit mutable.
- Las veces usada de una prenda se calculan sobre wear_event_items de la usuaria. Editar o borrar un outfit no cambia el pasado. wornCount, si se expone por compatibilidad, se deriva del historial.
- Archivar una prenda la oculta de nuevas propuestas; los eventos conservan el identificador histórico. El detalle muestra «prenda eliminada» sin recuperar imágenes borradas.
- B notifica su archivo mediante el contrato; C/D toleran referencias archivadas. Los nuevos eventos no aceptan prendas archivadas.
- Borrar la cuenta elimina también el historial, Auth y todos los buckets. No se conserva un historial identificable después de esa eliminación.

Las pruebas de referencia reproducen el caso: vestir top-1/bottom-1, cambiar el outfit a bottom-new y comprobar que la prenda nueva sigue con cero usos. Cada dominio añade pruebas de BD/RLS y de sus adaptadores.

## Compatibilidad y evolución

Cada PR que cambia contratos incluye un ejemplo productor y consumidor, un caso de error y una prueba de compatibilidad con los fixtures canónicos. Los endpoints reales de cada dominio se verifican en F1; los mocks son dobles de servicios ajenos, no sustitutos de la lógica que cada responsable debe implementar.

### ProfileRef.displayName y avatarAsset (A, aditivo, 20-12-2026)

- **Productor A:** el alta envía `displayName` como metadato y `handle_new_user()` lo copia a `profiles.display_name` (1–40 caracteres). `updateProfile({ displayName })` lo cambia. La foto de perfil vive en el bucket privado `avatars/<userId>/` (`uploadAvatar`/`deleteAvatar`) y se borra con la cuenta.
- **Consumidor C (saludo de «Hoy»):** `const r = await profilePort.getProfile(); const name = r.ok ? r.data.displayName ?? undefined : undefined;`. Sin nombre se mantiene «Buenos días» sin nombre.
- **Error:** un nombre vacío o de más de 40 caracteres devuelve `{ ok: false, error: { code: 'INVALID_INPUT' } }` (`INVALID_NAME` en el alta).
- **Compatibilidad:** los dos campos son opcionales; un `ProfileRef` sin ellos sigue siendo válido (`tests/domain-a/profileNameAvatar.test.mjs`).

Para un consumidor antiguo de markOutfitWorn(outfitId), el adaptador conserva la clave durante los reintentos de esa acción y devuelve response.outfit. No generar una clave nueva por cada intento de red.

## Calendario y referencias oficiales

- Meta interna: `2026-12-30T20:00:00+01:00` (30 de diciembre de 2026, 20:00 Europe/Madrid; `2026-12-30T19:00:00Z`). **No es el plazo oficial.**
- Reglamento oficial: `2026-12-31T23:45:00Z` (31 de diciembre, 23:45 UTC).
- Cabecera de Devpost: `2027-01-01T03:30:00+05:30`, equivalente a `2026-12-31T22:00:00Z`; no coincide con el reglamento. Confirmar la discrepancia con la organización.
- Elegibilidad: el resumen y el reglamento difieren en premios/elegibilidad; prevalece el reglamento y los requisitos se confirman con la organización.
- Diseño: [Stitch del equipo](https://stitch.google.com/projects/7502021487195168571), referencia visual de las pantallas. Cada dominio registra sus desviaciones y evidencias propias.
- Referencias: [evento](https://hackthefashion-global-26.devpost.com/), [reglamento](https://hackthefashion-global-26.devpost.com/rules) y [Clothsy](https://clothsyai.fabricvton.com/docs/api/). Detalle y estado en [REFERENCES.md](REFERENCES.md).

Los cruces reales se registran en los hitos de [#83](https://github.com/Fashion-Victims/Dressipe/issues/83); los mocks y fixtures de cada dominio no demuestran por sí solos autenticación, RLS, transacciones ni una llamada real de IA.
