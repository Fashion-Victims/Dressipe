# Verificación del bloque D

Implementación: [PR #95](https://github.com/Fashion-Victims/Dressipe/pull/95), dirigida a dev. Esta entrega implementa el alcance aislado de Fabiana y conserva abiertos los puntos que requieren cuentas, dispositivo, diseño o integración real.

## Actualización del 10 de diciembre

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
| #5 preview | EAS configurado, web validada, bundle Android compilado | Cuenta Expo, APK instalado y URL web HTTPS |
| #93 calidad | Pruebas y evidencias propias ejecutadas | Stitch, accesibilidad completa, nativo y servicio real |
| #83 entrega final | Guía, hitos y borrador Devpost en inglés | Integración, Clothsy, demo, medios y publicación |

Las 17 subtareas están en In Progress mientras se revisa la PR y se completan estas verificaciones. No se modifican responsable, estimación ni el reparto de 52 h por participante. Las historias de coordinación permanecen abiertas.

## Accesos y límites

Fabiana creó el proyecto Supabase lfzcvixuyobcpdpwbbem en Fashion Victims. Aún no se han aplicado allí las migraciones ni desplegado las funciones; hace falta la conexión autenticada. Expo/EAS y el proveedor IA siguen sin configurar en esta entrega. No se consumieron créditos IA ni se publicaron credenciales o fotos de personas.

Las reglas del evento exigen integrar Clothsy. Supabase es una decisión técnica del proyecto para persistencia, no un requisito ni un recurso de almacenamiento anunciado por el organizador. El proveedor de visión del bloque D y Clothsy son integraciones distintas.
