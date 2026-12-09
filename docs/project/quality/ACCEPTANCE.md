# Criterios de aceptación y evidencias

Cada dominio tiene una tarea de 4 h para pruebas de su implementación, accesibilidad y evidencia: 2 h de preparación/ejecución, 1 h de revisión y evidencia y 1 h de corrección/reserva. Los defectos de alcance mayor se reestiman.

## Común a las cuatro participantes

- Flujos de éxito, vacío, carga, error y red lenta; reintento sin duplicar operaciones. No dejar spinners indefinidos.
- Android y navegador: permisos denegados, navegación atrás y refresco/deep link cuando aplique.
- Controles con etiqueta accesible, foco visible en web, contraste mínimo 4,5:1 para texto normal y objetivos táctiles de al menos 44 × 44. El estado no depende solo del color.
- Comparación con Stitch de las pantallas propias: jerarquía, espaciado, tipografía, mensajes y estados. Adjuntar evidencia y registrar desviaciones acordadas.
- Tests con dos usuarias y tokens caducados. Una usuaria de prueba no puede leer, modificar, borrar ni firmar imágenes de la otra. No registrar fotos, claves, tokens o URLs firmadas en logs.
- PR con comandos reproducibles, versión de contrato y evidencia. Los tests de referencia de esta PR no sustituyen las pruebas de RLS ni una demo real.

## A — cuenta, perfil y try-on

Confirmación de correo, reenvío, recuperación de contraseña y enlace inválido/caducado; retorno al móvil/web con redirects autorizados y sesión renovada. Logout y borrado impiden nuevas operaciones autorizadas con la identidad eliminada. El borrado es reintentable y completa Auth, BD y storage.

La cuenta demo sirve una sesión/espacio aislado por visitante o una muestra de solo lectura; un visitante no puede destruir el material de otros. El modo elegido se documenta y se prueba.

Try-on: consentimiento adulto vigente, validación de tamaño/tipo de imagen, autorización de cada prenda, idempotencia y cupo global atómico. Mantener el límite interno de 90 créditos del equipo y reservar el margen para evaluación; comprobar saldo real y evitar invocaciones en CI. Guardar resultado propio antes de caducidad; simular error, rechazo, timeout y repetición. Registrar latencia real sin prometer un resultado en un tiempo que no se ha medido.

## B — armario y experiencia visual

Captura/galería con permiso denegado, archivo no válido y upload interrumpido; reintento sin duplicar garments. Validar bytes y tipo en servidor. Etiquetado con categorías válidas y fallback manual utilizable.

Archivar una pieza conserva el historial sin permitir nuevas propuestas con ella; borrar su imagen no deja una URL accesible. Mostrar usos desde eventos inmutables de C mediante fixture/adaptador propio. Revisar pantallas 5–8 y aportar capturas/clip y prueba corta de comprensión del flujo; no inventar resultados de usuarias.

## C — tiempo, outfits e historial

Tiempo no disponible: permitir ciudad/ocasión manual o una alternativa explícita, sin presentar clima inventado como real. Rechazar IDs de prendas ajenas/archivadas y JSON inválido del LLM. Registrar un uso dos veces con la misma clave produce un solo evento; cambiar después el outfit no cambia los contadores históricos.

La métrica de sostenibilidad se limita a hechos observables, por ejemplo prendas reutilizadas/usos registrados. No convertirla en CO2, ahorro de agua o compras evitadas sin método y evidencia.

## D — inspiración, guardado y distribución

Importación: solo HTTPS, rechazar credenciales embebidas/direcciones locales o privadas, resolver y comprobar todos los destinos IP, revalidar cada redirección y limitar tiempo, bytes y tipo MIME. Evitar DNS rebinding en el transporte. No basta con comprobar el prefijo del texto de la URL. Si no puede extraerse una imagen segura, ofrecer captura manual.

Guardar no duplica looks al repetir una acción. Compartir: comprobar capacidad y HTTPS en web; proporcionar descarga cuando no esté disponible. No usar URI local como mecanismo de compartir web. Android/iOS utilizan su adaptador nativo. Una imagen corporal privada se comparte únicamente por acción explícita de la usuaria, sin crear enlaces públicos permanentes.

## Integración progresiva y publicación

#83 coordina dos puntos de comprobación durante F1, con objetivos internos del 16 y 23 de diciembre: cuenta/armario/outfit y después try-on/guardar/borrado. Cada autora prepara fixtures y pruebas desde el inicio; cuando ambos adaptadores están disponibles se registra evidencia real. Si no lo están, la evidencia queda pendiente, nunca se declara aprobada por un mock.

Antes del cierre: instalar APK, abrir web por HTTPS, recorrer una cuenta nueva y la demo, completar el circuito real y comprobar aislamiento/borrado. Revisar datos y medios finales. El vídeo definitivo y la publicación siguen teniendo dependencias reales explícitas.
