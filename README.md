# Dressipe

Mobile and web app to manage your wardrobe, get AI outfit suggestions and try clothes on virtually with Clothsy.

Built with Expo (React Native + TypeScript), Expo Router, NativeWind and Supabase.

> Work in progress. Setup, architecture and usage docs will be added during the hackathon.

## Getting started

Requirements: Node.js 20+ and the Expo Go app (SDK 58) on your phone.

```bash
npm install
npm start          # scan the QR code with Expo Go
npm run web        # open in the browser
npm run lint
npm run typecheck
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

The [work plan and issue snapshot](docs/project/README.md) document domain ownership, estimates, shared contracts and integration dependencies in Spanish. The allocation covers 66 subtasks and 42 estimated hours per participant; US-00.1 and US-00.2 remain outside that total.

Use the [live GitHub Projects board](https://github.com/orgs/Fashion-Victims/projects/1) for current status.
