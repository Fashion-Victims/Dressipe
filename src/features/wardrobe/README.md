# Bloque B · Armario y prendas

Pantalla 5 **Mi armario** (US-05) con grid de prendas, búsqueda y filtros por categoría, color y
temporada. También cubre los estados de carga, error, armario vacío y «sin resultados».

## Estructura

- `src/contracts/wardrobe/index.ts`: contrato `GarmentRef` v1.1, validación y errores tipados.
- `src/contracts/wardrobe/ports.ts`: puerto público `Result<T>` para consumidores de otros dominios.
- `src/features/wardrobe/filter.ts`: filtrado, facetas y contadores (lógica pura).
- `src/features/wardrobe/machine.ts`: máquina de estados carga/vacío/error (lógica pura).
- `src/features/wardrobe/api.ts`: adaptador real de Supabase (PostgREST + Storage) sobre `fetch`.
- `src/features/wardrobe/runtime.ts`: selección demo/live y resolución de imágenes.
- `src/features/wardrobe/useGarments.ts`: hook de la pantalla.
- `src/features/wardrobe/ui.tsx` y `WardrobeScreen.tsx`: interfaz según el design system de Stitch.

## Modo demo (por defecto)

Sin variables de entorno, la pantalla usa prendas de ejemplo (`fixtures.ts`, imágenes en
`assets/wardrobe/`). No hay llamadas de red, IA ni credenciales. Las prendas archivadas y las que
están pendientes de procesar no aparecen en el grid.

## Modo real (Supabase)

Define:

```sh
EXPO_PUBLIC_WARDROBE_MODE=live
EXPO_PUBLIC_SUPABASE_URL=https://<proyecto>.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<clave-publica>
```

El dominio A inyecta la sesión verificada con `configureWardrobeSession({ userId, accessToken })`
y la refresca o limpia al cerrar sesión. El adaptador:

- Lee `garments` con PostgREST filtrando por `user_id` y confiando además en RLS.
- Convierte `snake_case` de la base de datos a `camelCase` del contrato y valida cada fila.
- Firma imágenes privadas del bucket `garment-images` al leerlas (URL efímera, nunca guardada).
- Distingue sesión caducada, límite de peticiones, red y errores del servidor.

Las escrituras de prendas (`createGarment`, `tagGarment`, …) pertenecen a las subtareas US-06/07.
Este alcance es solo lectura y no escribe tablas de otros dominios.

## Verificación

```sh
npm run test:domain-b   # contrato, filtros, estados y adaptador con fetch simulado
npm run lint
npm run typecheck
npm run build:web
```

Las pruebas cubren: validación y rutas seguras de imagen, filtrado por categoría/color/temporada y
búsqueda sin acentos, prendas archivadas/pendientes ocultas, estados de la pantalla, mapeo de filas,
error de sesión/red/servidor y firma de assets de otras usuarias rechazada.

## Integración

- Filtrado en cliente sobre la lista de la usuaria (armario personal, pocas prendas); el puerto
  `listGarments(filter?)` también admite filtrado para otros consumidores.
- No modifica componentes ni tablas de C/D; los outfits de cada prenda (US-08) se leen por el
  adaptador de C cuando esté disponible.
- Siguiente cruce real: cuenta → armario → outfit, registrado en #83.
