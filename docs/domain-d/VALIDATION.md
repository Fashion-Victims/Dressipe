# Verificación del bloque D

Las PR [#95](https://github.com/Fashion-Victims/Dressipe/pull/95), [#117](https://github.com/Fashion-Victims/Dressipe/pull/117) y [#118](https://github.com/Fashion-Victims/Dressipe/pull/118) están integradas en dev. **16 subtareas y tres historias de Fabiana están en Done (19 tarjetas)**. La planificación sigue en 52 h por participante; #2/#3 no se modificaron.

## Estado vigente

Actualización del 14 de diciembre: [integración alojada A/B/C/D](../project/quality/INTEGRATION.md)
y [evidencia de publicación web](../project/evidence/integration/web-2026-12-14.json).
Las 12 migraciones y cinco funciones están desplegadas; el borrado aislado de Auth/BD/Storage
ya se verificó con dos cuentas temporales. Las referencias del 10 de diciembre se conservan
como evidencia histórica del bloque D.

| Estado | Tarjetas | Alcance |
| --- | --- | --- |
| Done | #5, #8, #58–#60, #62–#64, #66–#69, #78, #80, #87, #93 | Preview, infraestructura/contratos D, inspiración, matching, lookbook, exportación, medios y calidad propia |
| Done | #57, #61, #65 | Historias D con sus subtareas verificadas |
| In Progress | #83 | Proveedor/Clothsy, recorrido UI completo y entrega final; circuito API/BD y borrado ya verificados |
| In Progress | #74, #79 | Historias compartidas: dependen de criterios y entregas pendientes, no solo del paquete D |

## Pruebas ejecutadas

- [Código D y ocho recorridos web](https://github.com/Fashion-Victims/Dressipe/actions/runs/48591672084): 66 pruebas D; inspiración, cambio, guardado persistente, vacío, enlaces inválidos, captura, OutfitDraft guardado antes de navegar a Probar, descarga alternativa de compartir y cancelación sin descarga. Se ejecutan en móvil y escritorio.
- [Supabase local](https://github.com/Fashion-Victims/Dressipe/actions/runs/48591672189): 106 aserciones pgTAP (11 D), aislamiento entre identidades, Storage privado, idempotencia y demo de solo lectura; lint SQL sin errores.
- [Lint, tipos y otros dominios](https://github.com/Fashion-Victims/Dressipe/actions/runs/48591672062): aprobados. Ambos entrypoints Edge D pasan Deno.
- [APK actual y dos recorridos Android](https://github.com/Fashion-Victims/Dressipe/actions/runs/48586231171): compilado para ARM64/x86_64, instalado en Android 35, probado con Maestro 2.13.0. Captura desde galería, cambio de prenda, persistencia tras reiniciar, hoja de compartir y PNG guardado en MediaStore. Los ocho checks de la PR #118 pasaron.

El primer APK de Expo mostraba las imágenes de fixture, pero fallaba al compartirlas: Android devolvía nombres de recursos en lugar de rutas de archivo. La PR #117 copia esos recursos a la caché privada antes de compartir/guardar. La prueba instalada reprodujo el fallo y confirmó su corrección; las pruebas web por sí solas no lo detectaban.

APK verificado de CI: commit de integración `3648adb400a9de568c474e74ac0bd3502f35f2ba`, 61073531 bytes, SHA-256 `d5451240becf50581b075c53a3e1ab0d4c9690cee6d6ab6581a14ae3f8a2b733`. Se conserva fuera de Git en `github-project-1/domain-d-evidence/android-build-48586231171`, con metadatos. Firma de preview desechable; no es la firma Expo. No se afirma prueba física de iOS ni llamada IA real.

## Revisión visual y accesibilidad

Capturas D de pantallas 13–15 revisadas en móvil y escritorio; imágenes cargadas, comparación responsive y textos legibles. Las capturas/MP4/WebM llevan modo fixture, procedencia original y captions en inglés. El empaquetador rechaza fixtures como entrega final.

D consume ahora los tokens de `src/ui/theme.ts`, con contraste comprobado por `npm run test:ui`. Se contrastó la exportación oficial de Stitch de la PR #105: [hallazgos y diferencias](VISUAL_REVIEW.md). La PR #118 alinea la paleta, formas, espaciado y escala de texto; añade collage comparativo móvil y rejilla de looks adaptable. La fuente del sistema conserva la desviación de Lato documentada por el kit común.

La inspección de la jerarquía Android detectó que el estilo callback de Pressable no conservaba los 50 dp declarados: algunos objetivos medían unos 21 dp. Se cambia a estilo de objeto con estado pressed explícito y se añade una comprobación de límites nativos de al menos 48 dp. También se sustituyen títulos de ruta internos por «Tu look» y «Guardar look». [Los ocho checks de #118](https://github.com/Fashion-Victims/Dressipe/pull/118/checks) están aprobados: dos recorridos Android y ambos botones medidos en **52 dp**. [Informe del APK y medición](evidence/android-runtime.json). #93 está cerrada y en Done; la corrección HTTPS de [#119](https://github.com/Fashion-Victims/Dressipe/pull/119) también tiene su CI aprobada. El adaptador alojado ya está verificado; no se declara una auditoría completa de accesibilidad.

## Supabase alojado y límites

Acceso verificado con la cuenta personal de Fabiana al proyecto `lfzcvixuyobcpdpwbbem` de Fashion Victims. Se revisó el esquema vacío y el dry-run antes de aplicar las **11 migraciones ya integradas en dev**. No se ejecutó el seed ni se reinició la base alojada. Se desplegaron `domain-d` y `analyze-pin`; [estado de migraciones y funciones](evidence/hosted-setup.json).

La prueba contra Auth → Edge → PostgREST/RPC → Storage usa dos identidades temporales y PNG propios. Comprueba guardado/consulta idempotente, conflicto de payload, aislamiento entre usuarias, rechazo de prendas ajenas, firma/descarga privada desde la URL pública del proyecto, matching por reglas y errores de sesión/configuración. [Informe verificable](evidence/hosted-runtime.json), con fecha y hashes del código probado, sin credenciales. Cuentas y objetos se eliminan al terminar, incluso ante fallos.

La ejecución real detectó dos fallos que Node no mostraba: `ipaddr.js` sin mapa de importación descubierto por el despliegue y `Buffer` global ausente en Edge. Cada función incluye ahora `deno.json`; los módulos importan Buffer explícitamente. El runtime alojado tampoco implementa el callback `lookup` de Node HTTPS ni conserva SNI al cambiar su hostname. La importación usa ahora TCP nativo hacia la IP pública validada y `Deno.startTls` con verificación del hostname original; limita tiempo, bytes y framing HTTP. Se probó el PNG propio publicado en ambos entrypoints, además de una URL privada firmada en domain-d. También se conserva `AUTH_REQUIRED` cuando el gateway de Supabase rechaza el JWT antes de entrar al handler. CI ejecuta una regresión de parsing en Deno, además del chequeo de tipos.

Repetición **explícita** con el CLI autenticado y sin proveedor IA configurado:

```sh
node --experimental-strip-types tests/domain-d/runtime/check.mjs --hosted-dressipe
```

El comando crea y elimina datos temporales únicamente en ese proyecto; guarda el informe en `test-results/domain-d-runtime/hosted.json`. Rechaza la ejecución si existe `D_AI_API_KEY`, para no consumir créditos. La clave administrativa solo se usa en memoria para las cuentas efímeras; las operaciones de producto usan el JWT de cada usuaria.

La cuenta Expo personal fabileoruf está autenticada. El proveedor de visión D y Clothsy son integraciones distintas y siguen pendientes en #83; no se han consumido créditos ni publicado fotos personales. La preview continúa identificada como demo y no cambia automáticamente a live. La integración completa con las pantallas/adaptadores reales A/B/C, la IA y el borrado de cuenta se verifica por separado en #83. Supabase es una decisión técnica del proyecto, no un almacenamiento prometido por el organizador.

## Actualización de integración · 16 de diciembre

La PR #132 conecta la sesión A con B/D, conserva el outfitId hacia try-on y verifica guardado
de imágenes propias. Diez comprobaciones alojadas aprobadas incluyen tryons, sustitución atómica
C, historial e aislamiento/borrado de dos usuarias. Chromium comprueba la conexión de UI con
Auth/Data API interceptadas. El proveedor Clothsy alojado y el recorrido UI completo con fotos
reales siguen pendientes. Véanse [integración](../project/quality/INTEGRATION.md) y [release](RELEASE.md).
