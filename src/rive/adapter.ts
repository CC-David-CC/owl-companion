import type { Mood } from "../model/types.js";

/**
 * Application-owned Rive bridge. The runtime itself is injected so the
 * contract logic here is testable without a real .riv file or browser.
 */

export const REQUIRED_ARTBOARD = "Main";
export const REQUIRED_STATE_MACHINE = "Presentation";

export const REQUIRED_PROPERTIES = [
  { name: "lookX", type: "number" },
  { name: "lookY", type: "number" },
  { name: "mood", type: "string" },
  { name: "round", type: "integer" },
] as const;

export const ALLOWED_TRIGGERS = ["blink", "catch", "success", "oops"] as const;
export type OwlTrigger = (typeof ALLOWED_TRIGGERS)[number];

export interface ArtboardProperty {
  type: string;
  set(value: number | string | boolean): void;
}

export interface ArtboardView {
  readonly name: string;
  hasStateMachine(name: string): boolean;
  getProperty(name: string): ArtboardProperty | null;
  fireTrigger(name: string): void;
  advance(dtSeconds: number): void;
  draw(canvas2d: unknown, width: number, height: number): void;
  delete(): void;
}

export interface RiveRuntime {
  open(fileBytes: Uint8Array): ArtboardView;
}

export interface OwlViewModel {
  lookX: number;
  lookY: number;
  mood: Mood;
  round: number;
}

export class RiveContractError extends Error {
  constructor(readonly missing: readonly string[]) {
    super(`rive contract missing: ${missing.join(", ")}`);
    this.name = "RiveContractError";
  }
}

/** Returns the missing contract names; empty array means the asset is usable. */
export function validateContract(view: ArtboardView): string[] {
  const missing: string[] = [];
  if (view.name !== REQUIRED_ARTBOARD) missing.push(`artboard '${REQUIRED_ARTBOARD}'`);
  if (!view.hasStateMachine(REQUIRED_STATE_MACHINE)) {
    missing.push(`state machine '${REQUIRED_STATE_MACHINE}'`);
  }
  for (const required of REQUIRED_PROPERTIES) {
    const property = view.getProperty(required.name);
    if (property === null || property.type !== required.type) {
      missing.push(`property '${required.name}' (${required.type})`);
    }
  }
  return missing;
}

export class RiveBridge {
  private view: ArtboardView | null = null;

  constructor(private readonly runtime: RiveRuntime) {}

  load(fileBytes: Uint8Array): void {
    // VERIFY(rive): confirm the pinned runtime's magic/header check; the
    // four-byte "RIVE" marker is the expected file signature.
    const header = String.fromCharCode(...fileBytes.subarray(0, 4));
    if (header !== "RIVE") {
      throw new RiveContractError(["file header (not a .riv binary)"]);
    }
    const candidate = this.runtime.open(fileBytes);
    const missing = validateContract(candidate);
    if (missing.length > 0) {
      candidate.delete();
      throw new RiveContractError(missing);
    }
    this.view?.delete();
    this.view = candidate;
  }

  update(viewModel: OwlViewModel): void {
    const view = this.view;
    if (view === null) return;
    view.getProperty("lookX")?.set(clamp(viewModel.lookX, -1, 1));
    view.getProperty("lookY")?.set(clamp(viewModel.lookY, -1, 1));
    view.getProperty("mood")?.set(viewModel.mood);
    view.getProperty("round")?.set(Math.max(0, Math.floor(viewModel.round)));
  }

  /** One-shot presentation triggers; never a source of score or state. */
  trigger(name: OwlTrigger): void {
    if (ALLOWED_TRIGGERS.includes(name)) this.view?.fireTrigger(name);
  }

  advance(dtSeconds: number): void {
    this.view?.advance(Math.min(Math.max(0, dtSeconds), 0.25));
  }

  draw(canvas2d: unknown, width: number, height: number): void {
    this.view?.draw(canvas2d, width, height);
  }

  get loaded(): boolean {
    return this.view !== null;
  }

  dispose(): void {
    this.view?.delete();
    this.view = null;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
