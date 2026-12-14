# Calidad de producto e integración temprana

El objetivo es una experiencia completa y demostrable: elegir una ocasión, obtener combinaciones con prendas propias, probar una prenda con Clothsy, guardar el look y registrar un uso real.

- [Contratos 1.1 y propiedad de datos](CONTRACTS.md).
- [Criterios y evidencias por dominio](ACCEPTANCE.md).
- [Preparación de demo y entrega](DELIVERY.md).
- [Referencias oficiales y puntos por confirmar](REFERENCES.md).
- [Contratos ejecutables y pruebas](../../../contracts/README.md).
- [Integración y validación cruzada](INTEGRATION.md): circuito, RLS local y pendientes reales.
- [Entorno local de Supabase, demo y RLS](../../../supabase/README.md).

El reparto pasa de 42 a **52 h estimadas por participante**: 6 h adicionales de alcance concreto y 4 h de calidad por dominio, incluidas 1 h de corrección/reserva por persona. Son 70 subtareas y 208 h; US-00.1 y US-00.2 conservan sus 6 h fuera de este reparto. No son horas reales medidas ni garantía de plazo. Si una validación descubre más trabajo, se actualiza la estimación y se recorta alcance opcional; no se ocultan horas para conservar una igualdad nominal.

Cada responsable desarrolla y verifica su dominio con contratos y dobles locales desde el primer día. Las validaciones reales entre dominios comienzan durante F1, a medida que se publican adaptadores. La coordinación de #83 registra cada cruce; no deja el primer recorrido integrado para el día de entrega. Una contraparte pendiente se registra como integración pendiente, sin bloquear el trabajo aislado.

La interfaz visual de referencia es [Stitch](https://stitch.google.com/projects/7502021487195168571). Su [exportación oficial](../../../stitch_dressipe_sustainable_wardrobe_app/README.md) está incorporada en `dev` mediante la PR #105. Cada módulo conserva su propia revisión visual; disponer del export no equivale a aprobar todas las pantallas.
