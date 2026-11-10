> Original design reference from 2026-10-30. This describes intended behavior, not current implementation or qualification. The current app README is authoritative for status. Pseudocode and template JSON here are documentation, not build entries.

# Owl Companion

**Interactive character toy · Rive web runtime + application state · single-player · phone required · flat-screen app**

> Planned design, not implemented or browser-tested. `index.pseudo.mjs` is an explanatory entry point, not a playable game.

## Experience

A small animated owl that follows attention, plays three short reaction games and settles quietly when ignored.

## What this demonstrates

- Rive state machines and data binding
- Layered character reactions
- Pointer, keyboard and touch interaction

## Rules and complete loop

- Activities: copy a blink pattern, catch a floating firefly and choose the matching expression.
- The application tracks rounds, scores and mood; Rive draws the response. No fabricated AI or microphone dependency.
- Inactivity leads to calm idle, not nagging notifications or resource-heavy endless animation.

## Bounded polished release

Three activities with five difficulty steps, a quiet companion mode and two original color palettes.

- Subtle blink/head turns instead of constant bouncing
- Reduced-motion pose mode
- Sounds unlock on interaction and have a visible mute

No multiplayer, accounts, server simulation or generic editor is required. Start, rules/help, play/activity, pause, outcome/goal feedback and retry must all be complete. Settings include volume/mute, reduced motion, contrast and game-specific options where meaningful. State changes occur in the game model; animations illustrate them.

## Rive inside this app

The main character, original expressive rig, activity feedback and idle behavior. The requested asset is `owl-companion.riv`; it is **not included**. See [RIVE.md](RIVE.md) for the authoring/integration contract. A placeholder or unrelated animated logo does not satisfy this requirement.

## Save behavior

Logical activity state and settings; no Rive pointer serialization. See [SAVE.md](SAVE.md). Loading starts paused; resume is explicit. Restart and load cancel stale callbacks and any owned AI work.

## Build sequence

Implement the rule loop in [gameplay.pseudo.txt](gameplay.pseudo.txt); bind the exact app lifecycle from [index.pseudo.mjs](index.pseudo.mjs); complete [CONTROLS.md](CONTROLS.md); author/integrate [RIVE.md](RIVE.md); then satisfy [ACCEPTANCE.md](ACCEPTANCE.md). Do not add XR or a 3D engine solely to widen the technology list.

Target wave: **1**. Integrator first reads [AGENTS.md](../../../../../docs/games/design-reference/ORIGINAL-INSTRUCTIONS.md); do not guess host APIs from symbolic helper names.

Use original/licensed artwork and audio. Keep the scope small enough to polish; expand content only after the release gates pass.
