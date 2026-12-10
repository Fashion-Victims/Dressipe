# Contratos verificables 1.1

La especificación pública vive en [manifest.json](manifest.json) y en [el acuerdo de integración](../docs/project/quality/CONTRACTS.md). El índice documenta tipos, operaciones, firmas, rutas, propiedad de datos, fixtures, referencias, decisiones de diseño y calendario. [index.mjs](index.mjs) valida el manifest; los dominios pueden desarrollar y probar sus adaptadores por separado.

[reference.mjs](reference.mjs) contiene una referencia ejecutable pura para el registro histórico de uso, navegación y selección de compartir/descargar. Sus pruebas cubren cambios posteriores del outfit, reintentos, separación de usuarias y diferencias web/nativo.

~~~sh
node --test tests/contracts/*.test.mjs
node --test tests/contracts/index.test.mjs
node scripts/check-project.mjs
~~~

Node.js 24 o superior. No requiere instalar paquetes, credenciales ni llamar a IA.

Estas pruebas no implementan autenticación, RLS, transacciones de Supabase, carga de imágenes, pantallas ni llamadas reales a Clothsy. Los kits #84–#87 y las tareas de calidad de cada dominio deben añadir sus pruebas contra los adaptadores reales. El servidor obtiene userId de la sesión verificada; la función de referencia recibe ese contexto ya validado. La restricción única y la atomicidad de wear_events deben implementarse en la BD, no confiar en un array en memoria.
