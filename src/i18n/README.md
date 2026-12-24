# Idiomas

La app está en español e inglés. Se elige en Perfil → «Idioma» y se guarda en el dispositivo. La
primera vez se usa el idioma del dispositivo: español si es `es-*`; inglés en los demás casos.

- Los textos se escriben en español en el código, dentro de `t('…')`. Ese texto es la clave de
  `en.ts`, donde está la versión inglesa. Si falta, se muestra el español.
- `t('Generar {looks} looks', { looks })` para textos con datos.
- `tWord(color)` para palabras guardadas en los datos (categorías, colores, temporadas, ocasiones).
  En la base de datos siempre se guardan en español.
- Los mensajes de error de contratos y modelos siguen en español: se traducen al mostrarlos
  (`StatusBanner` y `Notice` ya lo hacen).
- Los nombres que escribe la usuaria y las ciudades no se traducen.
- `EXPO_PUBLIC_DEFAULT_LANGUAGE=es` fija el idioma inicial; lo usa la prueba de Android.

`tests/ui/i18n.test.mjs` falla si un texto no tiene versión inglesa.
