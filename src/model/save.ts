import { isDifficulty } from "./types.ts";
import { OwlSession, type OwlSnapshot } from "./owlSession.ts";
import type { BlinkState, FireflyState, MatchState } from "./activities.ts";

export const SAVE_FORMAT = "ksu.game.save";
export const SAVE_SCHEMA_VERSION = 1;
export const SAVE_APP_ID = "owl-companion";
export const DEFAULT_MAX_SAVE_BYTES = 8 * 1024 * 1024;

export interface OwlSaveEnvelope {
  format: typeof SAVE_FORMAT;
  schemaVersion: typeof SAVE_SCHEMA_VERSION;
  appId: typeof SAVE_APP_ID;
  kind: "logical-snapshot";
  gameBuild: string;
  contentVersion: string;
  payload: OwlSnapshot;
}

export class SaveError extends Error {
  readonly reason: string;
  constructor(reason: string) {
    super(`owl-companion save rejected: ${reason}`);
    this.reason = reason;
    this.name = "SaveError";
  }
}

function fail(reason: string): never {
  throw new SaveError(reason);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonNegativeNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return isNonNegativeNumber(value) && Number.isInteger(value);
}

function isValidBlinkState(value: unknown): value is BlinkState {
  if (typeof value !== "object" || value === null) return false;
  const s = value as Record<string, unknown>;
  return (
    isNonNegativeInteger(s.round) &&
    Array.isArray(s.pattern) && s.pattern.length >= 2 && s.pattern.length <= 6 &&
    s.pattern.every((eye) => eye === 0 || eye === 1 || eye === 2) &&
    isNonNegativeInteger(s.inputIndex) && (s.inputIndex as number) <= s.pattern.length &&
    isNonNegativeInteger(s.correctSteps) && (s.correctSteps as number) <= s.pattern.length &&
    isNonNegativeNumber(s.score) &&
    (s.phase === "playing" || s.phase === "result")
  );
}

function isValidFireflyState(value: unknown): value is FireflyState {
  if (typeof value !== "object" || value === null) return false;
  const s = value as Record<string, unknown>;
  return (
    isNonNegativeInteger(s.round) &&
    isNonNegativeInteger(s.stepIndex) &&
    isFiniteNumber(s.stepRemainingMs) && (s.stepRemainingMs as number) >= -250 && (s.stepRemainingMs as number) <= 900 &&
    Array.isArray(s.targets) && s.targets.length >= 5 && s.targets.length <= 9 && (s.stepIndex as number) <= s.targets.length &&
    s.targets.every(
      (target) =>
        typeof target === "object" &&
        target !== null &&
        isNonNegativeNumber((target as { x?: unknown }).x) && ((target as { x: number }).x <= 100) &&
        isNonNegativeNumber((target as { y?: unknown }).y) && ((target as { y: number }).y <= 100) &&
        typeof (target as { caught?: unknown }).caught === "boolean",
    ) &&
    isNonNegativeNumber(s.score) &&
    (s.phase === "playing" || s.phase === "result")
  );
}

function isValidMatchState(value: unknown): value is MatchState {
  if (typeof value !== "object" || value === null) return false;
  const s = value as Record<string, unknown>;
  return (
    isNonNegativeInteger(s.round) &&
    isNonNegativeInteger(s.target) && (s.target as number) <= 2 &&
    Array.isArray(s.options) && s.options.length >= 3 && s.options.length <= 6 &&
    s.options.every((option) => isNonNegativeInteger(option) && option <= 2) &&
    isNonNegativeNumber(s.score) &&
    (s.phase === "playing" || s.phase === "result")
  );
}

export function validateSnapshot(value: unknown): asserts value is OwlSnapshot {
  if (typeof value !== "object" || value === null) fail("payload is not an object");
  const s = value as Record<string, unknown>;
  if (
    s.phase !== "menu" &&
    s.phase !== "playing" &&
    s.phase !== "result" &&
    s.phase !== "quiet"
  ) {
    fail("invalid phase");
  }
  if (!isNonNegativeInteger(s.rngState)) fail("invalid rngState");
  if (s.activityId !== null && s.activityId !== "blink" && s.activityId !== "firefly" && s.activityId !== "match") {
    fail("invalid activityId");
  }
  if (!isDifficulty(s.difficulty)) fail("invalid difficulty");
  if (s.blink !== null && !isValidBlinkState(s.blink)) fail("invalid blink state");
  if (s.firefly !== null && !isValidFireflyState(s.firefly)) fail("invalid firefly state");
  if (s.match !== null && !isValidMatchState(s.match)) fail("invalid match state");
  for (const key of [
    "totalScore",
    "roundsPlayed",
    "idleMs",
    "sessionOk",
    "sessionTotal",
  ]) {
    if (!isNonNegativeNumber(s[key])) fail(`invalid ${key}`);
  }
  if (s.mood !== "calm" && s.mood !== "focus" && s.mood !== "happy") fail("invalid mood");
  if (typeof s.settings !== "object" || s.settings === null) fail("invalid settings");
  const settings = s.settings as Record<string, unknown>;
  if (typeof settings.muted !== "boolean") fail("invalid settings.muted");
  if (typeof settings.reducedMotion !== "boolean") fail("invalid settings.reducedMotion");
  if (settings.palette !== "ember" && settings.palette !== "moss") fail("invalid palette");
  if (typeof settings.quietMode !== "boolean") fail("invalid settings.quietMode");
}

export function encodeSave(session: OwlSession): string {
  const envelope: OwlSaveEnvelope = {
    format: SAVE_FORMAT,
    schemaVersion: SAVE_SCHEMA_VERSION,
    appId: SAVE_APP_ID,
    kind: "logical-snapshot",
    gameBuild: "unbound",
    contentVersion: "1",
    payload: session.snapshot(),
  };
  return JSON.stringify(envelope);
}

export function decodeSave(
  text: string,
  maxBytes: number = DEFAULT_MAX_SAVE_BYTES,
): OwlSaveEnvelope {
  if (text.length > maxBytes) fail("document exceeds the size limit");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    fail("document is not valid JSON");
  }
  if (typeof parsed !== "object" || parsed === null) fail("document is not an object");
  const envelope = parsed as Record<string, unknown>;
  if (envelope.format !== SAVE_FORMAT) fail("unknown format");
  if (envelope.schemaVersion !== SAVE_SCHEMA_VERSION) fail("unsupported schema version");
  if (envelope.appId !== SAVE_APP_ID) fail("wrong app id");
  if (envelope.kind !== "logical-snapshot") fail("unexpected kind");
  if (typeof envelope.gameBuild !== "string" || typeof envelope.contentVersion !== "string") {
    fail("missing build metadata");
  }
  validateSnapshot(envelope.payload);
  return envelope as unknown as OwlSaveEnvelope;
}

export function sessionFromSave(envelope: OwlSaveEnvelope): OwlSession {
  return new OwlSession("restore", envelope.payload);
}
