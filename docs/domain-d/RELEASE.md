# Preview y coordinación de entrega

## Actualización · 16 de diciembre

- Web publicada: [preview](https://dressipe-fashion-victims--demo.expo.app/inspiration), despliegue
  `0bnv1m30t7`, fuente `76f69c8`. Incluye Hoy, ocasión/tiempo y try-on de las PR #127/#128/#131,
  sugerencias/persistencia #129/#130 y conexión de sesión #132. La preview sigue en modo fixture.
  Ocho recorridos D aprobados en CI y siete rutas/archivos comparados byte a byte con la publicación.
- [APK CI instalado y probado](https://github.com/Fashion-Victims/Dressipe/actions/runs/49766846662):
  dos recorridos Android aprobados. Checkout `a0f9a99`, cuyo árbol Git es idéntico a `76f69c8`;
  firma de preview desechable. [Evidencia](../project/evidence/integration/android-2026-12-16.json).
- [APK firmado por Expo](https://expo.dev/accounts/fabileoruf/projects/dressipe/builds/c849deb7-8e66-48aa-81c6-017a42f9a52c):
  terminado, fuente `76f69c8`. Ambos APK se descargaron y verificaron por tamaño, SHA-256 e
  integridad ZIP; la prueba instalada corresponde al APK CI, con el mismo código y otra firma.
- Supabase: 14 migraciones y siete funciones activas con JWT. `tryon` y `suggest-outfits`
  desplegadas; diez comprobaciones alojadas aprobadas, incluidas `tryons`, aislamiento/borrado y
  guardado A → D mediante los adaptadores de sesión. [Evidencia](../project/evidence/integration/hosted-2026-12-16.json).
- La sesión live se verifica también desde Chromium (Auth/Data API interceptadas): inicio,
  navegación a B, restauración/guardado de imagen propia en D y cierre sin peticiones posteriores.
  [Evidencia UI](../project/evidence/integration/live-session-web-2026-12-16.json).
- Clothsy fue probado por A en su entorno local; falta configurar/validar el proveedor alojado.
  No se consumieron créditos en estas comprobaciones. El recorrido UI completo y los medios finales
  siguen en #83; no se ha enviado la candidatura.

## Historial de preview · 14 de diciembre

- [Web publicada](https://dressipe-fashion-victims--demo.expo.app/inspiration): despliegue `6jkjln16i8`,
  artefacto CI del commit `e233ac6`, ocho recorridos web aprobados y siete rutas/archivos comparados
  byte a byte con la publicación HTTPS. Incluye los cambios de las PR #120–#125. Continúa en modo fixture.
- [Compilación Android actual de CI](https://github.com/Fashion-Victims/Dressipe/actions/runs/49260828396):
  fuente `6b0fdd5` (misma implementación de la app); compilación e instalación aprobadas, dos recorridos Maestro y controles táctiles de al menos 48 dp. [Evidencia Android](../project/evidence/integration/android-2026-12-14.json).
- [Nueva build firmada por Expo](https://expo.dev/accounts/fabileoruf/projects/dressipe/builds/73e9fb92-6bdf-4c37-af9f-bf22fe39dfd7):
  fuente `e233ac6`, terminada. La build anterior `6f37a2d5` terminó, pero no contiene las últimas pantallas A.
- Supabase: 12 migraciones sincronizadas y cinco funciones activas con JWT (`domain-d`, `analyze-pin`,
  `check-body-photo`, `tag-garment`, `delete-account`). CORS permite el origen de la web publicada.
  [Informe alojado](../project/evidence/integration/hosted-2026-12-14.json): dos identidades,
  circuito A/B/C/D, borrado aislado e imágenes anidadas en cinco buckets, con limpieza al terminar.
- IA/Clothsy, recorrido UI completo, medios finales y candidatura continúan pendientes en #83.

## Historial de preview · 10 de diciembre

- [Preview web HTTPS](https://dressipe-fashion-victims--demo.expo.app/inspiration): fixtures, sin proveedor IA ni conexión al proyecto Supabase alojado. Versión publicada c93c6ac; despliegue noorhpcapi. La validación CI posterior tiene ocho recorridos aprobados.
- [APK actual de CI y prueba instalada](https://github.com/Fashion-Victims/Dressipe/actions/runs/48586231171): artefactos `domain-d-current-android-apk` y `domain-d-android-evidence`, con APK ARM64/x86_64, SHA-256, commit, JUnit y capturas. Dos recorridos Android 35 aprobados; botones medidos en 52 dp y PNG exportado confirmado en MediaStore. Retención 60 días.
- El APK CI usa una clave de preview desechable. Para instalarlo sobre una app con firma Expo puede ser necesario desinstalar la preview anterior; se perderían sus datos locales de fixture. La distribución con la firma del equipo sigue en Expo.
- [Nueva build Expo](https://expo.dev/accounts/fabileoruf/projects/dressipe/builds/6f37a2d5-fcb6-43b3-ae8a-403a9fb799a7): solicitada desde b377284 con las correcciones de compartir, objetivos táctiles y revisión Stitch; en compilación en la consulta del 10 de diciembre a las 16:24 UTC. Su estado se consulta en Expo. El primer APK 6d21df33/a2402f6 es histórico y tiene el fallo de exportación; no usarlo como preview corregida. `scripts/release/android-preview.json` conserva el manifiesto histórico, no es la entrada del workflow actual.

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

Proyecto creado por Fabiana: [Dressipe](https://supabase.com/dashboard/project/lfzcvixuyobcpdpwbbem), organización Fashion Victims. Acceso personal verificado. Las 14 migraciones de dev y siete funciones están desplegadas; los adaptadores y el circuito API/BD se comprobaron contra el proyecto real. Los proveedores IA siguen sin configurar; véase [VALIDATION.md](VALIDATION.md).

Para cambios futuros, inspeccionar las migraciones remotas y el dry-run antes de aplicar solo cambios revisados. Los dos entrypoints D incluyen su `deno.json`, que el CLI descubre al desplegar; no dependen de un mapa de importación pasado manualmente.

Configurar los secrets desde el panel o un archivo local ignorado; nunca subirlos al repositorio. El modo ACCOUNT_MODE=live ya conecta la sesión A con B/D; TRYON_MODE=live activa el adaptador del probador. Confirmar las rutas privadas y el proveedor antes de una entrega live. Comprobar la función en el runtime Edge real: el test Node no certifica por sí solo compatibilidad del transporte TLS/DNS.

## Medios

Cada participante exporta sus capturas/clip y un manifiesto con domain, screenId, file, mode (fixture/real), contractVersion v1.1, captionEn, provenance y approved. scripts/release/check-media.mjs valida archivos y etiquetas; compose-media.mjs genera una galería HTML portable.

La validación --final exige medios reales y aprobados. Nunca renombrar un fixture como real para superar el control. CI conserva el vídeo original WebM y exporta un MP4 compatible para el paquete de C, junto a PNG, manifiesto y galería HTML. El vídeo final de C combina los cuatro paquetes. Mantener consentimiento/procedencia privada de fotos reales fuera del repo.

## Hitos de #83

| Comprobación | Evidencia necesaria | Estado |
| --- | --- | --- |
| Cuenta → armario → outfit, objetivo 16 dic | Sesión real A, garments B y saveOutfit C | API/BD alojada verificada; recorrido UI pendiente |
| Inspiración → probar → guardar, objetivo 23 dic | Endpoint D desplegado, outfitId C y try-on A | API/sesión A → D y tryons verificados; proveedor y recorrido UI completo pendientes |
| Borrado de cuenta | Auth + tablas/buckets desplegados, dos usuarias | Verificado, incluidas tryons e imágenes anidadas |
| APK/web y medios definitivos | Instalación, HTTPS, vídeo C, README B | Pendiente de entrega conjunta |

Meta interna: 30-12-2026 20:00 Europe/Madrid. Confirmar la diferencia entre horas publicadas por el evento. #83 y sus historias de coordinación permanecen abiertas hasta aportar evidencia real.

## Smoke del APK instalado

El workflow Domain D Android preview compila la revisión actual y genera un APK con dos arquitecturas. Después verifica su SHA-256, lo instala en Android 35 y ejecuta Maestro 2.13.0. No necesita credenciales Expo ni IA. El artefacto identifica exactamente el commit de integración compilado y su firma desechable.

El recorrido equivale al web: inspiración → cambiar prenda → guardar → reiniciar → lookbook → compartir → descargar; otro caso abre la galería y selecciona una captura original. `tests/domain-d/native/run.sh` conserva informe, capturas, jerarquía, logcat y MediaStore. La comprobación de objetivos táctiles lee límites reales de la jerarquía Android; no se limita a mirar estilos declarados.

Para reproducir con Java/Maestro y el APK instalado en un emulador:

```sh
mkdir -p tests/domain-d/native/media android-evidence
cp assets/domain-d/inspiration.png tests/domain-d/native/media/inspiration.png
maestro test --test-output-dir android-evidence/flows tests/domain-d/native
python3 tests/domain-d/native/check-targets.py
```

No equivale a probar un dispositivo físico ni iOS. Los fixtures están identificados y no consumen créditos IA. El artefacto final del evento se valida en #83.
