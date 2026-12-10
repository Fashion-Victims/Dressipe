# Preview y coordinación de entrega

## Web

npm ci → npm run build:web → npm run preview:web. La preview local abre /inspiration. El workflow del dominio exporta web y conserva el artefacto junto a capturas, vídeo del recorrido y resultados de pruebas. Un artefacto descargable no es un despliegue público.

## APK con Expo

La configuración eas.json incluye preview Android como APK con modo demo. Proyecto vinculado a la cuenta personal fabileoruf: [Dressipe en Expo](https://expo.dev/accounts/fabileoruf/projects/dressipe), ID 9730ffea-156a-43f3-bcee-416454243b23. La sesión se comprobó con EAS CLI; no se guardan credenciales en el repositorio. Para iniciar sesión desde otra máquina: npx eas-cli@28.2.0 login --device. Después: npx eas-cli@28.2.0 build --platform android --profile preview.

La cuenta, el projectId y la firma de Android deben estar configurados antes de lanzar una build remota. No se han inventado identificadores ni generado cargos. Instalar el APK y recorrer inspiración → cambiar prenda → guardar → descargar/compartir, incluyendo permiso denegado y retorno desde galería.

## Supabase

Proyecto creado por Fabiana: [Dressipe](https://supabase.com/dashboard/project/lfzcvixuyobcpdpwbbem), organización Fashion Victims. La creación no implica que las migraciones, funciones ni el proveedor IA estén desplegados. El acceso autenticado del agente sigue pendiente; no enviar contraseñas o claves por chat.

Una propietaria/administradora crea Dressipe en Fashion Victims. C prepara el proyecto común. Revisar la migración D junto a las migraciones existentes antes de aplicar cambios. Con el CLI autenticado: supabase link --project-ref REF; supabase db push; supabase functions deploy domain-d.

Configurar los secrets desde el panel o un archivo local ignorado; nunca subirlos al repositorio. Activar modo live tras inyectar los adaptadores de sesión/armario/outfit y confirmar que las rutas de imágenes privadas son correctas. Comprobar la función en el runtime Edge real: el test Node no certifica por sí solo compatibilidad del transporte TLS/DNS.

## Medios

Cada participante exporta sus capturas/clip y un manifiesto con domain, screenId, file, mode (fixture/real), contractVersion v1.1, captionEn, provenance y approved. scripts/release/check-media.mjs valida archivos y etiquetas; compose-media.mjs genera una galería HTML portable.

La validación --final exige medios reales y aprobados. Nunca renombrar un fixture como real para superar el control. CI conserva el vídeo original WebM y exporta un MP4 compatible para el paquete de C, junto a PNG, manifiesto y galería HTML. El vídeo final de C combina los cuatro paquetes. Mantener consentimiento/procedencia privada de fotos reales fuera del repo.

## Hitos de #83

| Comprobación | Evidencia necesaria | Estado |
| --- | --- | --- |
| Cuenta → armario → outfit, objetivo 16 dic | Sesión real A, garments B y saveOutfit C | Pendiente de adaptadores reales |
| Inspiración → probar → guardar, objetivo 23 dic | Endpoint D desplegado, outfitId C y try-on A | Pendiente de integración |
| Borrado de cuenta | Auth + todas las tablas/buckets, dos usuarias | Pendiente de integración A |
| APK/web y medios definitivos | Instalación, HTTPS, vídeo C, README B | Pendiente de entrega conjunta |

Meta interna: 30-12-2026 20:00 Europe/Madrid. Confirmar la diferencia entre horas publicadas por el evento. #83 y sus historias de coordinación permanecen abiertas hasta aportar evidencia real.
