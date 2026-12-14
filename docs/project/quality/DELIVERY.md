# Experiencia, demo y entrega

## Recorrido principal

El relato es «redescubrir tu propio armario»: una persona adulta elige ocasión y ciudad, recibe tres combinaciones con prendas suyas, entiende por qué encajan, prueba una prenda, guarda el look y registra que lo ha vestido. La inspiración es un segundo recorrido; el spike Whole outfit sigue siendo opcional y oculto si falla.

Priorizar este circuito completo y los fallbacks antes de añadir más pantallas o efectos. En la demo se distingue una llamada real de un resultado precalculado; no presentar métricas ni testimonios ficticios.

## Evidencia para la evaluación

| Dimensión | Evidencia propia que preparar |
| --- | --- |
| Implementación | Uso real de Clothsy, manejo de fallos/idempotencia y pruebas de contratos/RLS |
| Diseño | Circuito coherente basado en Stitch, revisión accesible y estados de error comprensibles |
| Impacto | Problema concreto del armario propio, observaciones de pruebas consentidas y métricas de reutilización verificables |
| Idea | Explicar la conexión entre prendas propias, contexto, prueba virtual y uso posterior |

Medir latencia del try-on desde solicitud hasta imagen visible en varias pruebas consentidas dentro del presupuesto. Documentar muestra, condiciones y fallos; no prometer precisión o sostenibilidad no medidas.

## Vídeo de 1–3 minutos

Propuesta de montaje: problema/contexto (15 s), armario y propuestas (35 s), try-on real y manejo de espera (40 s), guardar/historial (20 s), valor y cierre (10 s). Ajustar según el material real, manteniendo el límite del evento.

Cada dominio aporta su clip con manifiesto y consentimiento/licencias comprobados. C prepara guion/montaje con clips de ejemplo desde el inicio. La versión pública lleva narración/subtítulos y explicación en inglés; las capturas con interfaz castellana llevan traducción o explicación en inglés. No reutilizar música o marcas sin derecho de uso.

## Calendario y acceso

Meta interna: **30 de diciembre de 2026 a las 20:00 Europe/Madrid** (`2026-12-30T20:00:00+01:00`, 19:00 UTC), conservando el día previsto y explicitando la zona del equipo. **No es una afirmación del plazo oficial.**

El reglamento marca el cierre el **31 de diciembre de 2026 a las 23:45 UTC** (`2026-12-31T23:45:00Z`); la cabecera de Devpost muestra **1 de enero 03:30 IST** (`2027-01-01T03:30:00+05:30`), equivalente a `2026-12-31T22:00:00Z`. Ambas horas son diferentes entre sí y de la meta interna: verificar el plazo con la organización y conservar la meta interna anterior. Hay también diferencias entre resumen y reglas sobre premios/elegibilidad; no basar una decisión en el resumen.

D prepara el paquete y coordina el cierre; el equipo designa quién lo presenta como representante. Verificar repo accesible, instrucciones, assets con licencia, enlace/build, credenciales demo, vídeo público y disponibilidad durante la evaluación. No se publica automáticamente ni se cambia la visibilidad del repositorio desde esta PR.
