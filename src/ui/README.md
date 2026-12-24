# Base UI accesible (US-00.3)

Tokens y primitivas compartidas para todas las pantallas. Se basan en el design system de Stitch
(`stitch_dressipe_sustainable_wardrobe_app/dressipe_design_system.md`) y en el prototipo
[Stitch oficial](https://stitch.google.com/projects/7502021487195168571).

```ts
import {
  Button,
  Card,
  Chip,
  StatusBanner,
  AppText,
  colors,
  spacing,
  radius,
  typography,
} from '@/ui';
```

## Tokens

| Grupo      | Tokens                                                                                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Color      | `primary #96CDD0`, `onPrimary/ink #1E2A2B`, `muted #546162`, `surface #F6F7F5`, `card #FFFFFF`, `tint #EBF5F5`, `outline #BCC9CA`, `error #AE2B33`, avisos y éxito. |
| Espaciado  | `xs 4`, `sm 8`, `bento 12`, `md 16`, `page 20`, `lg 24`, `xl 32`, `section 40`.                                                                                     |
| Radio      | `sm 8`, `default 14`, `md 16`, `lg 20`, `xl/card 28`, `full 9999`.                                                                                                  |
| Tipografía | `displayLgMobile 28/36`, `headlineMd 20/28`, `bodyMd 14/22`, `labelMd 13/18`, etc.                                                                                  |
| Táctil     | `touchTarget = 44`.                                                                                                                                                 |

`src/features/wardrobe/theme.ts` reexporta estos tokens, de modo que el dominio B usa una única
fuente de verdad.

## Componentes

- `Button`: variantes `primary | secondary | ghost`, `disabled`, `loading`, icono y `fullWidth`.
  Foco visible, objetivo mínimo 48 px y `accessibilityState { disabled, busy }`.
- `Chip`: selección con `accessibilityState.selected`, `disabled` y punto de color opcional; 44 px.
- `Card`: superficie `card | tint | surface` con radio 28 y sin bordes duros.
- `StatusBanner`: estados `info | success | warning | error` con icono + texto (nunca solo color),
  `alert` en error/aviso y `liveRegion` para anuncios.
- `AppText`: variantes tipográficas y tonos semánticos.
- `Text` y `TextInput`: sustituyen a los de React Native y aplican **Lato** (`assets/fonts/`, cargada en
  `src/app/_layout.tsx`). Hasta peso 500 usan Regular y desde 600, Bold, como en Figma.

## Accesibilidad

- Contraste WCAG AA (≥ 4,5:1) verificado en `src/ui/a11y.ts` y `tests/ui/tokens.test.mjs`.
- Foco visible mediante borde `colors.ink` en botones y chips.
- Estados identificables por icono, texto y `accessibilityState`, no solo por color.
- Objetivos táctiles ≥ 44 × 44.

## Desviaciones conocidas

- La comparación visual se apoya en las capturas reales de
  [`docs/project/evidence/domain-b/`](../../docs/project/evidence/domain-b/REVIEW.md); no se declara
  una auditoría con lector de pantalla todavía.

## Verificación

```sh
npm run test:ui
npm run lint
npm run typecheck
```
