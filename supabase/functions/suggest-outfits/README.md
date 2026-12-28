# suggest-outfits (bloque C)

Genera hasta tres propuestas con el armario propio, la ocasión y el tiempo. Es una Edge Function de Supabase con JWT verificable; el handler y el proveedor son puros y se prueban con dobles.

## Contrato

Petición `POST`:

```json
{ "occasion": "Casual", "city": { "name": "Valencia", "latitude": 39.47, "longitude": -0.38 }, "limit": 3 }
```

`occasion` es obligatorio; `city` y `limit` (1..5) son opcionales. Respuesta correcta:

```json
{
  "ok": true,
  "data": {
    "occasion": "Casual",
    "limit": 3,
    "source": "ai",
    "fallbackReason": null,
    "weatherUnavailable": false,
    "weather": { "city": {}, "observedAt": "", "temperatureC": 0, "precipitationMm": 0, "weatherCode": "0" },
    "suggestions": [
      { "occasion": "Casual", "explanation": "...", "garmentIds": ["..."] }
    ]
  }
}
```

`source` es `ai` o `fallback`. En fallback, `fallbackReason` contiene `AI_TIMEOUT`, `AI_UNAVAILABLE`, `INVALID_AI_RESPONSE` o `AI_NOT_CONFIGURED`. El error `INSUFFICIENT_WARDROBE` se devuelve cuando no hay prendas propias y activas suficientes. Superado el tope de propuestas, la función responde `429` con `QUOTA_EXCEEDED` (no gasta una llamada a la IA).

## Seguridad y autonomía

- El `user_id` se obtiene de `/auth/v1/user` con el token Bearer; nunca se confía en un `userId` del cliente.
- El armario se consulta con RLS y `user_id=eq.<sesión>`, `status=eq.ready`, `archived=eq.false`.
- **Cupo por usuaria**: antes de llamar a la IA se ejecuta `public.c_suggest_quota` (`20261228120000_c_suggest_quota.sql`), que registra la petición en `suggest_requests` y levanta `QUOTA_EXCEEDED` al llegar a **30 propuestas en 24 h**. La usuaria demo no consume cupo y, si la RPC aún no está desplegada o falla, la función sigue sin tope (fail-open) para no dejar a nadie sin propuestas.
- La validación rechaza IDs ajenos, archivados, pendientes, repetidos, imposibles de combinar y campos inesperados; nunca sustituye una prenda inventada.
- El perfil y el tiempo entran como puertos inyectados; esta función no importa módulos internos de A ni de B.
- Sin `C_AI_API_KEY`, con timeout o con JSON inválido se usa el motor determinista local. Las pruebas no gastan créditos ni llaman a proveedores reales.

## Variables de entorno

- `SUPABASE_URL`, `SUPABASE_ANON_KEY`
- `C_ALLOWED_ORIGINS` (opcional, lista separada por comas)
- `C_AI_API_KEY`, `C_AI_MODEL`, `C_AI_BASE_URL`, `C_AI_TIMEOUT_MS` (opcionales)
- `C_AI_TOTAL_TIMEOUT_MS` (opcional, timeout total antes del fallback)

`C_AI_BASE_URL` y el adaptador de tiempo usan HTTPS. El tiempo de Open-Meteo no requiere credenciales.

## Verificación

```sh
npm run test:domain-c   # tests/domain-c/suggest-function.test.mjs usa fetcher/IA/tiempo falsos
npm run test:rls        # supabase/tests/c_suggest_quota.test.sql (tope, demo y ventana de 24 h)
npm run test:contracts
npm run check:project
npm run check:migrations
```

El despliegue y el cruce real con A/B y un proveedor de IA quedan registrados en #83 y #92.
