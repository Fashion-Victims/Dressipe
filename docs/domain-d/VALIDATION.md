# Verificación del bloque D

Implementación: [PR #95](https://github.com/Fashion-Victims/Dressipe/pull/95), dirigida a dev. Esta entrega implementa el alcance aislado de Fabiana y conserva abiertos los puntos que requieren cuentas, dispositivo, diseño o integración real.

## Cuenta personal y preview HTTPS

Expo autenticado como fabileoruf con es.fabileo@gmail.com. Proyecto real 9730ffea-156a-43f3-bcee-416454243b23. [Preview web](https://dressipe-fashion-victims--demo.expo.app/inspiration) actualizada con el artefacto de CI de c3bd802. Las rutas, bundles de entrada e imágenes muestreadas coinciden exactamente con CI. [Build Android](https://expo.dev/accounts/fabileoruf/projects/dressipe/builds/6d21df33-1728-4e0b-9ede-b29b485484b9) enviada desde a2402f6: compilación finalizada el 10 de diciembre de 2026 a las 13:38 UTC; instalación y recorrido nativo pendientes. Véase RELEASE.md para reproducir y consultar el estado.

Todos los checks de c3bd802 aprobaron: [recorridos web y D](https://github.com/Fashion-Victims/Dressipe/actions/runs/48554969438), [contratos, exportación y Supabase](https://github.com/Fashion-Victims/Dressipe/actions/runs/48554969113) y [lint, tipos y dominios A/B/C](https://github.com/Fashion-Victims/Dressipe/actions/runs/48554969078). El stack completo pasó 106 aserciones pgTAP (incluidas las 11 nuevas de D), con esquema sin errores de lint. Las cuatro pruebas web cubren móvil/escritorio y conservan capturas y vídeo.

Por indicación de Fabiana, #59 vuelve a su responsabilidad (4 h). El reparto vuelve a 52 h por participante y 208 h totales; la instantánea de docs/project se actualiza con el tablero. Se conserva la contribución inicial de Elena y se completa el análisis dentro de D, con revisión en la PR #95.

## Revisión de #59

Reutilizado el trabajo inicial de Elena y trasladada la implementación de analyze-pin a D, manteniendo reexportaciones de compatibilidad. Se comparten proveedor, prompt y validación con domain-d. Corregidos la pérdida de errores HTTP en el cliente, la aceptación de firmas/MIME falsos, los límites que dependían de Content-Length y la delegación de URLs al proveedor sin comprobar su destino. Los entrypoints usan los secrets propios D_*.

Las 60 pruebas D pasan, incluidas las 11 regresiones nuevas de #59; también se verificaron los módulos A/B/C, lint, TypeScript y ambos entrypoints Deno. La tarea aislada tiene pruebas sin cuotas ni red real de IA; el despliegue y la prueba con proveedor autorizado se mantienen en #83. No se presenta la llamada simulada como resultado de visión real. #59 permanece In Progress hasta que se incorpore su código revisado en dev.

## Sincronización de la base compartida

252 pruebas de contratos/UI y dominios A/B/C/D aprobadas localmente tras la integración, junto con lint, TypeScript, exportación web, deno check y validación de migraciones/plan. Las 30 pruebas D incluyen el esquema compartido y la protección de la cuenta demo. El workflow de Supabase también aprobó el nuevo pgTAP de D contra el stack completo.

Incorporada dev hasta f4cd67b, incluida la corrección de sesión demo y redirects de A: contratos A/B/C, cuenta, armario y stack Supabase local. Los conflictos de configuración se concilian conservando ambos conjuntos de dependencias, scripts, permisos de cámara B, galería D y la cuenta Expo personal. Se elimina la copia anterior no desplegada de la migración D y se usa la incluida en el stack compartido. Una migración adicional impide modificar los datos demo de D, incluso mediante el RPC con privilegios; la prueba PostgreSQL cubre lectura anónima limitada al demo y rechazo de escrituras.

## Actualización del 10 de diciembre por la mañana

Sincronizada la rama con dev tras la incorporación de la PR #96 (armario B). Los conflictos se limitaban a .env.example y tsconfig.json: se conservan ambos modos demo, la configuración pública compartida y la exclusión de funciones Deno de la compilación móvil. Los archivos del dominio B se mantienen idénticos a dev.

Después de resolverlos: 24 pruebas B y 29 pruebas D aprobadas, junto con lint y TypeScript. La convivencia de los módulos no equivale todavía a su integración con una sesión y backend reales. Projects documenta que cada participante actualiza sus propias tareas y enlaza PR/evidencias; Done requiere criterios comprobados y, para código, PR incorporada en dev.

## Evidencia ejecutada

Verificado el 9 de diciembre de 2026:

- 13 pruebas del contrato de referencia y 29 pruebas propias aprobadas. Incluyen matching, compatibilidad de puertos, idempotencia, autorización, SSRF, proveedor IA simulado, subida/limpieza de imágenes, persistencia y manifiestos de medios.
- PostgreSQL/PGlite ejecuta la migración real con dos usuarias, RLS de tablas/Storage, restricciones de escritura y el RPC transaccional. Auth/Storage se inicializan mediante un bootstrap desechable de pruebas.
- 4 pruebas de navegador aprobadas: dos recorridos, cada uno en web móvil y escritorio. Cubren cambio de prenda, guardado, persistencia tras recargar, descarga, estado vacío y errores de entrada/demo.
- Lint y TypeScript aprobados. El entrypoint Edge pasa deno check con Deno 2.9.9 en un árbol de dependencias separado de la app móvil.
- Exportación web aprobada en CI. Exportación Android/Hermes compilada localmente; esto todavía no es un APK instalado.
- Capturas originales revisadas visualmente en móvil y escritorio; imágenes cargadas y contenido legible. La comparación contra Stitch sigue pendiente de acceso al prototipo.

[Ejecución CI del bloque D](https://github.com/Fashion-Victims/Dressipe/actions/runs/48352450208), commit d261b1d. Artefacto domain-d-preview-and-evidence: web exportada, capturas PNG, clip MP4/WebM, manifiestos, galerías HTML y resultados. Retención configurada: 60 días.

La primera ejecución detectó una incompatibilidad de Image.resolveAssetSource en web que impedía cargar/descargar fixtures. Se corrigió usando expo-asset y la prueba comprueba ahora la carga real de imagen y la descarga.

## Estado de las tareas

| Alcance | Entrega disponible | Pendiente |
| --- | --- | --- |
| #87 contratos/kit | Puertos, fixtures, productor/consumidor, guía | Revisión de PR |
| #8, #59, #60, #62 backend/IA | Handler, importación segura, matching y adaptador configurable | Despliegue Supabase y proveedor autorizado |
| #58, #63, #64, #66, #67 pantallas | Flujo completo aislado, estados y persistencia | Comparación Stitch y cruces reales A/B/C |
| #69 datos/privacidad | Migración y pruebas de PostgreSQL/RLS | Verificación en proyecto Supabase real |
| #68 exportación | Web verificada y adaptador nativo implementado | Compartir/guardar/permisos en APK instalado |
| #78, #80 medios | PNG, MP4/WebM, manifiesto y galería; validación final rechaza fixtures | Revisión visual y medios definitivos para #83 |
| #5 preview | Cuenta Expo vinculada, preview HTTPS publicada y APK generado | Instalación y prueba del APK en un dispositivo |
| #93 calidad | Pruebas y evidencias propias ejecutadas | Stitch, accesibilidad completa, nativo y servicio real |
| #83 entrega final | Guía, hitos y borrador Devpost en inglés | Integración, Clothsy, demo, medios y publicación |

Las tareas propias pendientes se mantienen en revisión/validación mientras se revisa la PR y se completan estas comprobaciones; la instantánea de Projects conserva también los avances posteriores del equipo. No se modifican responsable, estimación ni el reparto de 52 h por participante. Las historias de coordinación permanecen abiertas.

## Accesos y límites

Fabiana creó el proyecto Supabase lfzcvixuyobcpdpwbbem en Fashion Victims. Aún no se han aplicado allí las migraciones ni desplegado las funciones; hace falta la conexión autenticada. Expo/EAS ya está vinculado a la cuenta personal; el proveedor IA sigue sin configurar. No se consumieron créditos IA ni se publicaron credenciales o fotos de personas.

Las reglas del evento exigen integrar Clothsy. Supabase es una decisión técnica del proyecto para persistencia, no un requisito ni un recurso de almacenamiento anunciado por el organizador. El proveedor de visión del bloque D y Clothsy son integraciones distintas.
