# Integración y validación cruzada (#83)

Coordinación de los recorridos reales entre dominios. Este documento registra qué se valida de
forma automática y qué sigue pendiente de servicios reales o de revisión humana.

## Sesión compartida A → B/C/D

Con `EXPO_PUBLIC_ACCOUNT_MODE=live`, `DomainSessionProvider` restaura la sesión de A antes
de montar las rutas y la entrega a `configureWardrobeSession` y `configureDomainD`.
También sincroniza los enlaces de confirmación, las renovaciones, el cambio de cuenta y el cierre.
B/D renuevan el token mediante A antes de cada petición y rechazan llamadas de una identidad anterior.
El guardado D → C adapta el borrador al contrato público de C, cuya RPC deriva la identidad.

Configurar URL y clave pública de Supabase, y `EXPO_PUBLIC_TRYON_MODE=live` para el probador.
La clave Clothsy solo existe en Secrets: `A_CLOTHSY_API_KEY` y `A_TRYON_PROVIDER=clothsy`.
Las previews públicas siguen usando fixtures. Las pantallas C pendientes conservan su alcance aislado.

`tests/domain-a/liveDomains.test.mjs` cubre el paso de imágenes propias de A a D, cambio de token,
cierre/cambio de cuenta, borradores D → C y renovación concurrente. La prueba alojada añade
`tryons`, aislamiento y borrado en dos cuentas temporales, sin iniciar trabajos de Clothsy.

El job **Live session handoff in browser** exporta la app en modo live y comprueba con Chromium
inicio → armario → guardar imagen try-on → cierre. Intercepta Auth y Data API con datos de prueba;
demuestra la conexión de UI, mientras que el informe alojado verifica permisos/datos reales.

## Circuito principal

`armario (B) → outfit (C) → guardar look (D) → registrar uso (C) → historial por prenda (B)`,
con cuenta/perfil (A) como base. Los adaptadores hablan el contrato v1.1
([manifest](../../../contracts/manifest.json) · [acuerdo](CONTRACTS.md)).

## Validación automática

| Nivel            | Comando                                                                       | Qué demuestra                                                                                                            | Límite                            |
| ---------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------- |
| Contratos        | `npm run test:contracts`                                                      | Formato 1.1, rutas e historial inmutable de referencia                                                                   | No toca la BD                     |
| Dominios A/B/C/D | `npm run test:domain-a` · `test:domain-b` · `test:domain-c` · `test:domain-d` | Adaptadores y reglas con dobles                                                                                          | No prueba RLS real                |
| RLS/PostgreSQL   | `npm run test:rls`                                                            | pgTAP con dos usuarias sobre Supabase local                                                                              | No ejecuta UI ni Edge Functions   |
| Circuito cruzado | `npm run test:circuit`                                                        | Auth/perfil, prendas, outfit, `d_save_look`, `c_mark_outfit_worn`, uso en B y aislamiento RLS **contra PostgreSQL real** | Sin UI, Clothsy ni funciones Edge |
| Proyecto remoto  | `npm run verify:supabase`                                                     | Aislamiento y RPCs contra un Supabase remoto (lectura por defecto)                                                       | Requiere usuarios de prueba       |

El workflow `project-quality` arranca Supabase local, ejecuta pgTAP y después
`npm run test:circuit` (dos usuarias, limpieza al terminar). El circuito usa
`SERVICE_ROLE_KEY` solo en CI/local para crear y borrar las cuentas de prueba.

## Qué cubre `test:circuit`

- A: sesiones y perfiles creados por el trigger.
- B: alta de prendas y lectura de composición/usos.
- C: outfits, `outfit_items`, `c_mark_outfit_worn` idempotente, conflicto de clave y `worn_count`.
- D: `d_save_look` idempotente, conflicto de payload y aislamiento de looks.
- RLS: B no puede leer ni editar prendas/outfits/looks de A.
- Limpieza: filas y usuarios de prueba; sin `SERVICE_ROLE_KEY` los `wear_events` permanecen por ser
  inmutables (usar entorno desechable).

## Pendiente de servicios reales

1. **Proveedores IA**: configurar y validar visión A/B/D con credenciales personales/del equipo.
   `check-body-photo`, `tag-garment`, `analyze-pin`, `domain-d` y `delete-account` ya están desplegadas;
   la ausencia de IA devuelve un error explícito y no se presenta como un resultado real.
2. **Clothsy/try-on**: consentimiento, cupo y polling con saldo real (bloque A, #21–#26).
3. **Prueba de usuarias**: el circuito remoto y el borrado ya están verificados con dos identidades
   temporales; falta el recorrido completo desde la interfaz con las participantes (#83).
4. **Medios y publicación**: capturas/clip definitivos, APK/web, cuenta demo y Devpost (D, #82/#83).
5. **UI end-to-end**: Playwright web + Maestro Android existen para D; falta el recorrido completo
   armario → outfit → guardar → uso y el smoke de una cuenta nueva.

## Estado por hitos internos

- **Hito 1 (cuenta → armario → outfit)**: contratos, dominios, RLS y circuito DB en CI.
- **Hito 2 (try-on → guardar → borrado)**: requiere Edge Functions/proveedores y validación real; se
  registra aquí y en la PR de release.

## Verificación alojada · 14 de diciembre de 2026

El proyecto `lfzcvixuyobcpdpwbbem` tiene las 12 migraciones de `dev`, incluidos colores favoritos.
Cinco funciones activas conservan verificación JWT. CORS permite el origen de la preview publicada
y rechaza orígenes ajenos. Las PR #124 y #125 están incorporadas, junto con la referencia Stitch #105.

`node scripts/verify-hosted-integration.mjs --hosted-dressipe` usa exclusivamente la sesión personal
del CLI, guarda credenciales en memoria y crea/elimina dos cuentas e imágenes originales temporales.
No usa fotos personales ni créditos IA. El informe local queda en `integration-evidence/hosted.json`,
fuera de la carpeta que Playwright limpia al iniciar.

- [Ocho comprobaciones alojadas](../evidence/integration/hosted-2026-12-14.json): perfiles,
  armario → outfit → look → uso/historial, idempotencia, aislamiento, CORS y fallbacks explícitos.
- [Migraciones sincronizadas](../evidence/integration/migrations-2026-12-14.json).
- Borrado real de Auth, filas de A/B/C/D e imágenes anidadas en los cinco buckets; la segunda
  cuenta y sus imágenes permanecen accesibles. `tryons` aún no está implementado/desplegado;
  su futura integración debe ampliar esta prueba. La cuenta demo está protegida en servidor.
- Lint/tipos, 123 pruebas A y 35 C aprobadas. La regresión de caché C fuerza expiración y un fallo
  efectivo del proveedor antes de aceptar el último dato válido.

La web y el APK siguen identificados como previews con fixtures. Esta evidencia de API/BD no
certifica el recorrido UI completo ni sustituye Clothsy, los medios definitivos o la candidatura.

Cada defecto encontrado se corrige en su dominio; una contraparte pendiente se anota aquí sin
bloquear las pruebas propias. No se declara una integración real basándose solo en mocks.

## Verificación alojada · 16 de diciembre de 2026

14 migraciones sincronizadas y siete funciones activas con JWT; se añaden `tryons`, las RPC
atómicas C, `tryon` y `suggest-outfits`. Diez comprobaciones aprobadas con dos usuarias
temporales: guardado/sustitución atómicos, historial inmutable, RLS de tryons, guardado de su
imagen en D mediante la sesión compartida, CORS/autorización y borrado aislado. Limpieza completada.

[Evidencia alojada](../evidence/integration/hosted-2026-12-16.json). Las filas de try-on se crean
como fixtures con `live=false`; no se inician trabajos de proveedor. La compañera verificó Clothsy
en su entorno local (PR #131); la clave y la validación del proveedor alojado siguen aparte.
No se declara completado el recorrido UI con fotos reales ni la candidatura.
