# Bloque D — Inspiración, Tu versión y Lookbook

Implementación del dominio de Fabiana: #5, #8, #58–#60, #62–#64, #66–#69, #78, #80, #83, #87 y #93.

## Arranque independiente

1. Node.js 24 y npm ci.
2. npm run test:domain-d; npm run lint; npm run typecheck.
3. npm run web y abrir /inspiration. El modo predeterminado es demo, identificado en pantalla.
4. Explorar el ejemplo → cambiar camiseta → guardar con nombre → detalle → descargar/compartir.

Los looks demo persisten en el dispositivo/navegador mediante AsyncStorage, separados por identidad. Las ilustraciones de assets/domain-d son originales y se regeneran con npm run fixtures:d. No hay fotos de personas ni llamadas de IA en la demo. Los enlaces e imágenes propios requieren el servicio real; nunca se presenta un análisis prefabricado como análisis de una imagen subida.

## Contratos para A/B/C

Tipos y validadores públicos: src/contracts/lookbook/index.ts. La ruta /lookbook/save acepta un parámetro request con JSON de SaveLookRequest: garmentIds, imagePaths, assets opcionales, outfitId opcional y suggestedName opcional. Se recomienda AssetRef {bucket,path}; imagePaths sin bucket se adaptan a look-images por compatibilidad.

A inicializa configureDomainD({domain,wardrobe,outfits}) en cada cambio de sesión. domain se crea con createRemoteDomainD({url,publishableKey,session}); la sesión aporta userId y accessToken verificados. B inyecta listGarments; C inyecta saveOutfit. Sus puertos públicos devuelven Result<T>: consumePublicPorts de src/contracts/lookbook/ports.ts los convierte al servicio interno. D publica publishLookbookPort para conservar Result<T> hacia otros dominios. Al salir, configureDomainD(undefined). En modo live, la falta de sesión falla explícitamente y nunca abre la demo silenciosamente.

Probar guarda OutfitDraft por el puerto de C antes de navegar a /tryon/[id] con el outfitId devuelto. D no escribe en outfits ni garments. Guardar una versión sin probar no exige un outfitId.

publishLookbookPort(domain, newRequestId) acepta solicitudes v1 sin idempotencyKey y conserva una clave por objeto durante sus reintentos; los consumidores nuevos deben mantener una clave explícita por acción para sobrevivir a recargas. createLookExportPort(domain, exportLookImage) publica downloadLook/shareLook con Result<T>, imagen seleccionable y consentimiento explícito para exportar fotos corporales.

## Análisis de inspiración · #59

La función pública [analyze-pin](../../supabase/functions/analyze-pin/README.md) devuelve las prendas validadas del look. El cliente tipado conserva los errores de configuración, límites y disponibilidad. La función domain-d reutiliza el mismo proveedor al persistir la inspiración: una sola implementación de visión, con prompt y validación comunes.

Las pruebas de #59 viven en tests/domain-d/analyze-pin*.test.mjs y cubren el recorrido cliente → handler autenticado → proveedor, límites del cuerpo real, firmas/MIME, URLs públicas verificadas, CORS y fallos de IA. Los puertos permiten probar todo sin cuentas ni cuotas de otras participantes. La implementación inicial de Elena se conserva; Fabiana recupera la responsabilidad y las 4 h de la tarea.

## Backend y datos

Migración: supabase/migrations/20261210124000_d_inspiration_lookbook.sql. La migración 20261210140000_d_demo_readonly.sql impide escrituras de la cuenta demo, incluso mediante el RPC con privilegios. Es propiedad de D: inspirations, looks, RPC d_save_look y buckets privados inspiration-images/look-images. Requiere el bootstrap de Supabase de C; las tablas de B/C solo se consultan al guardar un look real.

El RPC obtiene auth.uid(), valida prendas propias/activas e imágenes bajo el prefijo de la usuaria y serializa reintentos por clave. Un payload distinto con la misma clave produce conflicto. Se impiden inserciones directas que salten estas comprobaciones. No se crean claves foráneas sobre garments/outfits para que archivar piezas no borre looks históricos.

La función domain-d verifica el token con Auth, conserva el JWT en las consultas (RLS), firma imágenes durante 120 s y no registra tokens ni imágenes. El proveedor IA queda en servidor. La extracción HTTPS comprueba todos los destinos DNS y fija la conexión TLS a la IP validada; cada redirect se vuelve a validar, con límites de bytes/tiempo. Si no puede extraer una imagen segura, solicita captura.

Variables de servidor: SUPABASE_URL, SUPABASE_ANON_KEY (inyectadas por Supabase), D_AI_API_KEY, D_AI_MODEL, D_AI_BASE_URL opcional y D_ALLOWED_ORIGINS (orígenes HTTPS exactos separados por comas). La clave administrativa no es necesaria. D_AI_MODEL debe admitir imagen y salida JSON compatible; no se ha consumido ninguna cuota durante estas pruebas.

El matching usa IA cuando está disponible y valida todos los IDs y categorías. Ante fallo, emplea la regla transparente de categoría/color con prendas propias activas. «Tu versión» muestra la similitud de cada prenda, calculada en la app por categoría, color y tipo de prenda.

Al subir una captura se abre un recorte propio (`CropCapture.tsx`): el de iOS solo permite un cuadrado y cortaría un look de cuerpo entero. El marco empieza en la imagen completa, así que recortar es opcional.

## Verificación y límites

Las pruebas de PostgreSQL usan PGlite con un bootstrap desechable de Auth/Storage y tablas de contrato. Ejecutan la migración real, políticas RLS, RPC e idempotencia con dos usuarias; no equivalen a haber desplegado Supabase.

El APK instalado tiene pruebas reproducibles en CI; la revisión de la exportación Stitch se registra en [VISUAL_REVIEW.md](VISUAL_REVIEW.md). El adaptador D ya está probado contra Auth, Edge, RPC y Storage alojados; [VALIDATION.md](VALIDATION.md) registra el alcance y la reproducción. El cruce completo con las pantallas reales A/B/C y los proveedores IA sigue pendiente. No cerrar #83 por disponer de una demo aislada. El borrado de cuenta de A ya se verificó contra el entorno alojado: elimina filas, incluidos tryons, y objetos anidados de ambos buckets D sin afectar a la otra usuaria. La sesión A → B/D y el guardado de imágenes de try-on ya están conectados en #132.

Referencia visual: https://stitch.google.com/projects/7502021487195168571, exportada en PR #105. D consume los tokens comunes de `src/ui/theme.ts`; el informe visual distingue correcciones, diferencias funcionales y límites de la referencia.
