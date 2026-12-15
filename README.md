# Owl Companion — desktop integration

Owl Companion is a single-player character toy with deterministic local rules:
copy a blink pattern, catch a moving firefly and match an expression. The app
keeps its model, RNG, settings, score and save state per window.

The desktop entry is `index.mjs`; `src/mount.ts` returns synchronously and
schedules the view after the app shell exists. Save and Open use the signed-in
desktop's `My files` context, with expected-version checks and conflict notices.
Loading pauses at the saved logical boundary and requires an explicit Resume.

## Current limitation

The standalone handoff does not include `owl-companion.riv`. The app therefore
shows a clearly labeled procedural owl and keeps the Rive property/triggers
adapter in `src/rive/` for a later authored asset. This does **not** complete
the Rive acceptance gate. The real `Main` artboard, `Presentation` state
machine, properties and triggers still need to be authored, loaded from the app
bundle and tested.

## Source

Ported from [the original design brief](design/README.md)
and the corresponding standalone implementation in the games worktree. The
rules and save codec have focused unit tests in that source workspace. The
desktop preview also has browser and account regression coverage.

## Desktop registration

The desktop registers the preview with the following integration points:

- `owl-companion` in `active-system/scripts/build-public-apps.py` and the
  app-builder ID list;
- an application-menu entry and `owl-companion` in launch/open,
  title, layout, and app-loading maps in `active-system/app.js`;
- `w.owlCompanion?.dirty` in the shared close-warning check; and
- routing recognized `appId: "owl-companion"` `.game.json` files from Files
  to this app in `active-system/desktop-apps.js`.

Current evidence:

- TypeScript check passed with TypeScript 7.0.2.
- `tests/owl-companion-browser.test.mjs` passed at desktop and 412×915 phone
  viewport sizes.
- `tests/owl-companion-account.test.mjs` passed real isolated account save,
  sync, fresh-session restore, phone-sized reopen, and account isolation.
- Chromium 156 was used. Physical-phone and Rive-artwork gates remain open.

A save captures its logical state before file checks and warns if the window is
closed during the save. Later edits remain unsaved. Open and new-activity
confirmation reject stale results if the companion changes while waiting.
The app pauses when its desktop window loses focus, is hidden or rolled up, and
requires Resume; it also pauses on browser blur. Invalid oversized activity
arrays are rejected, and finished firefly rounds with a small negative final
timer can reopen. Local desktop and emulated-phone account checks exercise save
races, stale opens, focus, synchronization and account isolation. Physical
phone, physical audio output and authored Rive artwork remain unverified.

The bundled Rive WASM has its MIT notice in `LICENSE.rive.txt`. It is included
for the future authored artwork; the current preview uses the local procedural
owl and does not load an external Rive asset.

A missing or invalid save used to restore a window now clears the failed
reference and leaves a paused companion. Local desktop and emulated-phone
account tests cover an invalid save, completing a blink activity, save/sync,
close/reopen and paused refresh; a phone-sized missing-save test also passed.
The original invalid file is untouched. Physical touch and authored Rive
artwork remain unverified.

## Design requirements

The original [design brief, controls, save rules, artwork and acceptance plans](design/README.md) are retained as reference. They describe targets; the implementation and qualification status above takes precedence.

## WebOS guest files and rendering

Guests can save Owl Companion in the current tab. Use the game's Open control
to choose a save in Files. Download **Owl Companion.game.json** from Files to
keep it after the tab closes. Guest saves do not sync to an account.
Signed-in sessions continue to use account files. Reopen the game after
changing accounts.

In the December 15, 2026 private Chromium preview at 1366 × 810, automated
guest checks saved the initial state, closed the window, reopened the file
through the game and saved it again. The downloads matched byte for byte
within each session. Reopening took 3.1 seconds on the NVIDIA RTX PRO 6000
and 3.1 seconds with SwiftShader. A separate WebGL probe confirmed
the browser renderer. This workflow ran with software rendering. Gameplay
performance, touch controls and signed-in recovery require separate checks.

Run the storage regression tests with Node 24 using
`node --test tests/game-workspace.test.mjs`.

## Desktop gameplay and recovery · December 15, 2026

When you open a saved activity, the Activity and Difficulty controls now show the choices in that save. An invalid file leaves the current choices intact.

The desktop preview played two matching rounds at level 3, reopened the first round, checked both selectors and continued from 15 to 30 points. Run `node --test tests/restore-controls.test.mjs` for the control regression tests.

These automated guest checks passed in a private Chromium preview at 1366 × 810 with both an NVIDIA RTX PRO 6000 and SwiftShader software rendering. A separate WebGL probe identified each renderer. The checks cover this workflow and do not measure frame rate or establish phone, XR or signed-in compatibility. Guest saves last only in the current tab. Download a copy from Files before closing it.
