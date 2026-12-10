# Dressipe · autonomía, calidad e integración temprana

Plan actualizado en GitHub: **70 subtareas, 208 horas estimadas; 52 horas por participante**. US-00.1 (#2) y US-00.2 (#3) quedan fuera de ese total y se conservan sin cambios por esta reorganización.

| Bloque | Responsable | Subtareas | Horas |
| --- | --- | ---: | ---: |
| A · Acceso, perfil y try-on | @nagicome03 | 20 | 52 |
| B · Armario y prendas | @elenaalmansacampos | 16 | 52 |
| C · Tiempo, outfits e historial | @cdecaprio | 17 | 52 |
| D · Inspiración, lookbook y entrega | @fabileoruf | 17 | 52 |

La igualdad se mide por esfuerzo estimado, no por cantidad de tarjetas. Las horas incluyen cuatro horas de calidad por dominio, con una hora de corrección/reserva; reestimar si aparecen defectos mayores.

## Trabajo independiente

Cada participante implementa sus adaptadores reales, fixtures y pruebas en su dominio. Los kits #84–#87 permiten sustituir los servicios ajenos siguiendo el contrato 1.1. Las tareas #90–#93 verifican seguridad, accesibilidad y evidencia propia desde F1. Nadie necesita esperar a que otra termine para desarrollar y probar su alcance aislado.

La integración completa requiere colaboración: #83 coordina cruces reales durante F1, con objetivos internos el 16 y 23 de diciembre. Las pruebas con mocks no demuestran que los módulos reales ya funcionen juntos. Cada autora corrige su dominio.

## Dependencias de cierre

- #82 prepara guion/montaje desde el inicio; necesita los cuatro paquetes #75–#78 para el vídeo definitivo.
- #83 prepara integración y entrega desde F1; su cierre requiere funciones, calidad y medios reales comprobados.
- Las otras 68 subtareas no tienen bloqueos entre participantes. El spike #26 es opcional.
- Las historias madre no suman horas adicionales. Los estados de las tarjetas reflejan trabajo real; actualizar el plan no termina funciones.

## Referencias

- [Diseño oficial en Stitch](https://stitch.google.com/projects/7502021487195168571): enlace confirmado; revisión visual pendiente de acceso.
- [Acuerdo 1.1 e inventario de datos](https://github.com/Fashion-Victims/Dressipe/issues/1).
- [Plan, contratos y criterios de calidad](quality/README.md).
- [HackTheFashion Global’26](https://hackthefashion-global-26.devpost.com/) y [reglas oficiales](https://hackthefashion-global-26.devpost.com/rules).

Meta interna de entrega: **30-12-2026 20:00 Europe/Madrid (19:00 UTC)**. Verificar con la organización la discrepancia de hora entre portada y reglas antes de enviar. Materiales públicos en inglés o con traducción. Priorizar el circuito armario → outfit → Clothsy → guardar → registrar uso y los fallbacks.

## Seguimiento de cada participante

Cada participante mantiene actualizadas sus propias subtareas mientras trabaja; si utiliza un agente, este actualiza las tarjetas de ese mismo alcance.

- **Todo**: todavía no se ha empezado.
- **In Progress**: trabajo iniciado, PR en revisión o validaciones propias pendientes. Añadir el enlace a la PR, las pruebas/evidencias y lo que falte.
- **Done**: criterios del alcance cumplidos y comprobados; cuando hay código, PR revisada e incorporada en dev. Abrir una PR por sí solo no completa la tarea.
- Registrar los accesos o verificaciones pendientes sin esperar a que todas terminen ni dar por hecha la integración real. #82 y #83 conservan sus condiciones de cierre conjunto.
- Cada responsable actualiza sus tarjetas; las historias madre se cierran cuando sus subtareas y criterios están completos. Mantener el reparto y las estimaciones acordadas.


## Acuerdos de trabajo

La especificación canónica está en [CONTRACTS.md](quality/CONTRACTS.md) y [manifest.json](../../contracts/manifest.json). El [inventario y las firmas públicas de #1](issues/1.md) complementan esos contratos. Cada responsable mantiene sus migraciones y adaptadores; las otras participantes consumen interfaces públicas y dobles locales.

Los kits #84–#87 tienen 3 h cada uno. #7 dispone de 2 h para el índice de contratos y referencias. #90–#93 añaden 4 h de calidad por dominio: 2 h de preparación/ejecución, 1 h de revisión/evidencia y 1 h de corrección/reserva.

No se confunde cerrar un alcance aislado con demostrar la integración real. Las evidencias de cruces se registran desde F1 en #83; las autoras corrigen los defectos de su dominio. Si el trabajo supera la reserva, reestimar y priorizar el circuito principal antes del spike opcional #26.

## Subtareas y carga

| Issue | Responsable | Horas | Ejecución |
| --- | --- | ---: | --- |
| [#4](issues/4.md) | @elenaalmansacampos | 6 | Autónoma |
| [#5](issues/5.md) | @fabileoruf | 2 | Autónoma |
| [#6](issues/6.md) | @cdecaprio | 5 | Autónoma |
| [#7](issues/7.md) | @cdecaprio | 2 | Autónoma |
| [#8](issues/8.md) | @fabileoruf | 5 | Autónoma |
| [#10](issues/10.md) | @nagicome03 | 3 | Autónoma |
| [#11](issues/11.md) | @nagicome03 | 4 | Autónoma |
| [#12](issues/12.md) | @nagicome03 | 2 | Autónoma |
| [#14](issues/14.md) | @nagicome03 | 2 | Autónoma |
| [#15](issues/15.md) | @nagicome03 | 1 | Autónoma |
| [#17](issues/17.md) | @nagicome03 | 3 | Autónoma |
| [#18](issues/18.md) | @nagicome03 | 2 | Autónoma |
| [#19](issues/19.md) | @nagicome03 | 1 | Autónoma |
| [#21](issues/21.md) | @nagicome03 | 6 | Autónoma |
| [#22](issues/22.md) | @nagicome03 | 2 | Autónoma |
| [#23](issues/23.md) | @nagicome03 | 5 | Autónoma |
| [#24](issues/24.md) | @nagicome03 | 2 | Autónoma |
| [#25](issues/25.md) | @nagicome03 | 1 | Autónoma |
| [#26](issues/26.md) | @nagicome03 | 2 | Autónoma |
| [#28](issues/28.md) | @elenaalmansacampos | 4 | Autónoma |
| [#29](issues/29.md) | @elenaalmansacampos | 2 | Autónoma |
| [#30](issues/30.md) | @elenaalmansacampos | 1 | Autónoma |
| [#32](issues/32.md) | @elenaalmansacampos | 5 | Autónoma |
| [#33](issues/33.md) | @elenaalmansacampos | 3 | Autónoma |
| [#34](issues/34.md) | @elenaalmansacampos | 1 | Autónoma |
| [#36](issues/36.md) | @elenaalmansacampos | 4 | Autónoma |
| [#37](issues/37.md) | @elenaalmansacampos | 2 | Autónoma |
| [#38](issues/38.md) | @elenaalmansacampos | 3 | Autónoma |
| [#40](issues/40.md) | @elenaalmansacampos | 4 | Autónoma |
| [#41](issues/41.md) | @elenaalmansacampos | 2 | Autónoma |
| [#43](issues/43.md) | @cdecaprio | 4 | Autónoma |
| [#44](issues/44.md) | @cdecaprio | 4 | Autónoma |
| [#45](issues/45.md) | @cdecaprio | 1 | Autónoma |
| [#47](issues/47.md) | @cdecaprio | 3 | Autónoma |
| [#48](issues/48.md) | @cdecaprio | 1 | Autónoma |
| [#50](issues/50.md) | @cdecaprio | 5 | Autónoma |
| [#51](issues/51.md) | @cdecaprio | 4 | Autónoma |
| [#52](issues/52.md) | @cdecaprio | 3 | Autónoma |
| [#53](issues/53.md) | @cdecaprio | 1 | Autónoma |
| [#55](issues/55.md) | @cdecaprio | 3 | Autónoma |
| [#56](issues/56.md) | @cdecaprio | 3 | Autónoma |
| [#58](issues/58.md) | @fabileoruf | 3 | Autónoma |
| [#59](issues/59.md) | @fabileoruf | 4 | Autónoma |
| [#60](issues/60.md) | @fabileoruf | 4 | Autónoma |
| [#62](issues/62.md) | @fabileoruf | 4 | Autónoma |
| [#63](issues/63.md) | @fabileoruf | 3 | Autónoma |
| [#64](issues/64.md) | @fabileoruf | 1 | Autónoma |
| [#66](issues/66.md) | @fabileoruf | 3 | Autónoma |
| [#67](issues/67.md) | @fabileoruf | 3 | Autónoma |
| [#68](issues/68.md) | @fabileoruf | 3 | Autónoma |
| [#69](issues/69.md) | @fabileoruf | 1 | Autónoma |
| [#71](issues/71.md) | @nagicome03 | 2 | Autónoma |
| [#72](issues/72.md) | @nagicome03 | 3 | Autónoma |
| [#73](issues/73.md) | @nagicome03 | 1 | Autónoma |
| [#75](issues/75.md) | @elenaalmansacampos | 5 | Autónoma |
| [#76](issues/76.md) | @nagicome03 | 3 | Autónoma |
| [#77](issues/77.md) | @cdecaprio | 2 | Autónoma |
| [#78](issues/78.md) | @fabileoruf | 2 | Autónoma |
| [#80](issues/80.md) | @fabileoruf | 2 | Autónoma |
| [#81](issues/81.md) | @elenaalmansacampos | 3 | Autónoma |
| [#82](issues/82.md) | @cdecaprio | 4 | Integración de medios |
| [#83](issues/83.md) | @fabileoruf | 5 | Integración final |
| [#84](issues/84.md) | @nagicome03 | 3 | Autónoma |
| [#85](issues/85.md) | @elenaalmansacampos | 3 | Autónoma |
| [#86](issues/86.md) | @cdecaprio | 3 | Autónoma |
| [#87](issues/87.md) | @fabileoruf | 3 | Autónoma |
| [#90](issues/90.md) | @nagicome03 | 4 | Autónoma |
| [#91](issues/91.md) | @elenaalmansacampos | 4 | Autónoma |
| [#92](issues/92.md) | @cdecaprio | 4 | Autónoma |
| [#93](issues/93.md) | @fabileoruf | 4 | Autónoma |
