# Preview y coordinación de entrega

## Preview publicada · 10 de diciembre

- [Abrir inspiración](https://dressipe-fashion-victims--demo.expo.app/inspiration): demo actualizada desde el artefacto de CI del commit c3bd802, con dev f4cd67b incorporado. [Despliegue identificado](https://dressipe-fashion-victims--gv6z3oaosy.expo.app/inspiration). HTML de inspiración/lookbook, los tres bundles de entrada y dos imágenes comprobados por coincidencia exacta con CI sobre HTTPS.
- [CI del recorrido y medios](https://github.com/Fashion-Victims/Dressipe/actions/runs/48554969438): cuatro pruebas web aprobadas en móvil/escritorio; capturas revisadas. [CI del stack Supabase](https://github.com/Fashion-Victims/Dressipe/actions/runs/48554969113): 106 aserciones pgTAP aprobadas y lint del esquema sin errores. Este stack es desechable y no despliega el proyecto alojado de Fabiana.
- [Compilación Android](https://expo.dev/accounts/fabileoruf/projects/dressipe/builds/6d21df33-1728-4e0b-9ede-b29b485484b9): finalizada con el perfil preview desde a2402f6. [Descargar APK](https://expo.dev/artifacts/eas/9zJGnCy76afc8QMwrOsGXe6Scqo0YnT45K_GR5Vk6kU.apk). La cuenta personal es fabileoruf, no la cuenta de empresa.
- El APK se instala en el emulador de CI; el recorrido de galería/compartir todavía está en validación en la PR #117. La web y el APK son demos con fixtures, sin proveedor IA ni conexión al Supabase real.
- Expo indica caducidad de esta build el 24 de diciembre. El APK está conservado localmente; generar una release definitiva para el evento.

## Web

npm ci → npm run build:web → npm run preview:web. La preview local abre /inspiration. El workflow del dominio exporta web y conserva el artefacto junto a capturas, vídeo del recorrido y resultados de pruebas. La preview HTTPS se publica con:

```sh
EXPO_PUBLIC_ACCOUNT_MODE=fixture EXPO_PUBLIC_WARDROBE_MODE=fixture EXPO_PUBLIC_DOMAIN_D_MODE=demo npm run build:web
npx eas-cli@28.2.0 deploy --environment preview --dev-domain dressipe-fashion-victims --alias demo --non-interactive --no-source-maps
```

El alias demo puede actualizarse; registrar siempre el commit publicado. No confundir el artefacto de CI con el despliegue público.

## APK con Expo

La configuración eas.json incluye preview Android como APK con modo demo. Proyecto vinculado a la cuenta personal fabileoruf: [Dressipe en Expo](https://expo.dev/accounts/fabileoruf/projects/dressipe), ID 9730ffea-156a-43f3-bcee-416454243b23. La sesión se comprobó con EAS CLI; no se guardan credenciales en el repositorio. Para iniciar sesión desde otra máquina: npx eas-cli@28.2.0 login --device. Después: npx eas-cli@28.2.0 build --platform android --profile preview.

La cuenta y el projectId están configurados y EAS creó la firma de Android. No se contrató un plan de pago. Instalar el APK y recorrer inspiración → cambiar prenda → guardar → descargar/compartir, incluyendo permiso denegado y retorno desde galería.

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

## Smoke del APK instalado

La PR #117 añade el workflow Domain D Android preview con Android 35, Maestro 2.13.0 y un APK EAS cuyo hash se verifica antes de instalar. `scripts/release/android-preview.json` identifica la build ensayada; actualizarlo al generar una nueva preview. La prueba no crea otra build ni consume créditos IA. El enlace de Expo puede caducar; se conserva una copia fuera de Git y debe renovarse antes de la entrega.

El recorrido equivale al smoke web: inspiración → cambiar prenda → guardar → reiniciar → lookbook → compartir → descargar. `tests/domain-d/native/run.sh` conserva el informe JUnit, capturas, jerarquía y logcat incluso cuando falla. Para reproducir con un emulador y APK ya instalados: `maestro test tests/domain-d/native/smoke.yaml`. No prueba un dispositivo físico ni iOS.
