# Dressipe

Mobile and web app to manage your wardrobe, get AI outfit suggestions and try clothes on virtually with Clothsy.

Built with Expo (React Native + TypeScript), Expo Router, NativeWind and Supabase.

> Work in progress. Setup, architecture and usage docs will be added during the hackathon.

## Getting started

Requirements: Node.js 24 (the CI version) and the Expo Go app (SDK 58) on your phone.

```bash
npm ci
npm start          # scan the QR code with Expo Go
npm run web        # open in the browser
npm run lint
npm run typecheck
npm run test:contracts
npm run check:project
npm run build:web   # verifies the current scaffold can be exported
npm run test:domain-d
```

## Project structure

- `src/app/`: routes (Expo Router). Every file is a screen; `_layout.tsx` files define navigators.
- `src/app/(tabs)/`: tab bar screens (Today, Wardrobe, What to wear, Inspiration, Lookbook).
- `src/components/`: shared components.
- Styling: NativeWind (Tailwind classes via `className`).

## Branches

- `main`: stable, release-ready code.
- `dev`: integration branch. Open pull requests against `dev`.

## Project planning

The [work plan and issue snapshot](docs/project/README.md) document domain ownership, estimates, shared contracts and integration dependencies in Spanish. The allocation covers 70 subtasks and 52 estimated hours per participant; US-00.1 and US-00.2 remain outside that total.

The [quality and delivery criteria](docs/project/quality/README.md) cover early integration, security, accessibility and demo evidence. [Contract references](contracts/README.md) test historical wear counts, navigation and sharing policy without credentials or AI calls.

[Domain D](docs/domain-d/README.md) implements Inspiration, Your version and Lookbook with a labelled offline demo, authenticated backend adapters and database/security tests. Other domains remain under development. Open /inspiration to explore the isolated flow. [Preview and release instructions](docs/domain-d/RELEASE.md) cover the APK setup, backend integration and evidence still required before final publication.

Official references: [Stitch prototype](https://stitch.google.com/projects/7502021487195168571), [HackTheFashion Global’26](https://hackthefashion-global-26.devpost.com/) and [event rules](https://hackthefashion-global-26.devpost.com/rules).

[Domain D validation evidence](docs/domain-d/VALIDATION.md) records the passing tests, captured flow, task progress and remaining live-service/native checks.

Use the [live GitHub Projects board](https://github.com/orgs/Fashion-Victims/projects/1) for current status.
