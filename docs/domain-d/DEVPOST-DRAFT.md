# Dressipe — Rediscover the wardrobe you already own

Draft for the final submission. Replace the verification notes with observed results before publishing.

## Inspiration

A saved outfit can feel like a shopping list. Dressipe turns that moment into a reason to look again at the clothes you already own.

## What it does

The intended end-to-end experience combines a personal wardrobe, occasion-aware outfit suggestions, virtual try-on with Clothsy, inspiration matching and a reusable lookbook. The inspiration flow describes a reference outfit and finds suitable pieces from the user's wardrobe. Missing pieces are shown without shopping recommendations. Users can change pieces, save a named look and export an image.

## How we built it

Expo, React Native and TypeScript power the mobile/web interface. Supabase provides authenticated data access and private image storage. The team owns separate domains connected through versioned contracts. Domain D includes an isolated demo, server-side vision/matching adapters, bounded HTTPS image imports, idempotent look saving and per-user access policies.

## Evidence to complete before submission

- Live Clothsy flow and measured latency, with the tested configuration.
- Installed APK and deployed HTTPS web URL.
- Consented user observations and measured wardrobe reuse; no unsupported environmental estimates.
- A 1–3 minute English demo, clearly identifying any precomputed sections.
- Team contributions, asset rights and links that remain accessible during judging.

This draft does not claim the full product is integrated or that the isolated fixtures demonstrate a live AI call.
