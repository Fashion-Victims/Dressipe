# Integración y validación cruzada (#83)

Coordinación de los recorridos reales entre dominios. Este documento registra qué se valida de
forma automática y qué sigue pendiente de servicios reales o de revisión humana.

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

1. **Edge Functions**: `tag-garment`, `analyze-pin`, `tryon` y `delete-account` con proveedores reales
   (Al generarse credenciales, `npm run verify:supabase` y el recorrido UI).
2. **Clothsy/try-on**: consentimiento, cupo y polling con saldo real (bloque A, #21–#26).
3. **Supabase remoto**: RLS/storage reales con dos personas y borrado de cuenta verificado (#72/#83).
4. **Medios y publicación**: capturas/clip definitivos, APK/web, cuenta demo y Devpost (D, #82/#83).
5. **UI end-to-end**: Playwright web + Maestro Android existen para D; falta el recorrido completo
   armario → outfit → guardar → uso y el smoke de una cuenta nueva.

## Estado por hitos internos

- **Hito 1 (cuenta → armario → outfit)**: contratos, dominios, RLS y circuito DB en CI.
- **Hito 2 (try-on → guardar → borrado)**: requiere Edge Functions/proveedores y validación real; se
  registra aquí y en la PR de release.

Cada defecto encontrado se corrige en su dominio; una contraparte pendiente se anota aquí sin
bloquear las pruebas propias. No se declara una integración real basándose solo en mocks.
