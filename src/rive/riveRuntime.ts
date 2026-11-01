import type { RiveRuntime } from "./adapter.js";

/**
 * REAL RIVE RUNTIME BINDING — PSEUDOCODE UNTIL AN AUTHORED .riv AND A
 * BROWSER BUILD EXIST. Do not treat this file as tested engine code.
 *
 * Intended low-level @rive-app/canvas@2.49.0 binding, to be qualified later:
 *
 *   import { RiveCanvas } from "@rive-app/canvas";
 *   const canvas = await new RiveCanvas({
 *     locateFile: (file) => new URL(`https://.../${file}`, import.meta.url).href,
 *   });
 *   const file = await canvas.load(new Uint8Array(bytes)); // actual loader TBD
 *   const artboard = file.artboardByName("Main");
 *   const machine = artboard.stateMachineByName("Presentation");
 *   const inputs = machine.inputs();
 *   // map "lookX"/"lookY"/"mood"/"round" inputs to NumberInput/StringInput,
 *   // fire triggers by name, advance(dt) once per frame, then render the
 *   // artboard into an owned canvas; delete() artboard/file on disposal.
 *
 * The bridge in adapter.ts is real code. This factory stays unimplemented
 * until the exact RiveCanvas loader/API is measured against a real asset.
 */
export async function loadRealRiveRuntime(): Promise<RiveRuntime | null> {
  // RIVE_ASSET_UNAVAILABLE: returns null so the view falls back honestly.
  return null;
}
