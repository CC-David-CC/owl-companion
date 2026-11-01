import {
  BlinkPatternActivity,
  ExpressionMatchActivity,
  FireflyActivity,
  QUIET_AFTER_MS,
  type BlinkState,
  type FireflyState,
  type MatchState,
} from "./activities.js";
import { Rng } from "./rng.js";
import type { ActivityId, Difficulty, Eye, Mood, PaletteId } from "./types.js";

export type OwlPhase = "menu" | "playing" | "result" | "quiet";

export interface OwlSettings {
  muted: boolean;
  reducedMotion: boolean;
  palette: PaletteId;
  quietMode: boolean;
}

export interface OwlSnapshot {
  phase: OwlPhase;
  rngState: number;
  activityId: ActivityId | null;
  difficulty: Difficulty;
  blink: BlinkState | null;
  firefly: FireflyState | null;
  match: MatchState | null;
  totalScore: number;
  roundsPlayed: number;
  mood: Mood;
  idleMs: number;
  sessionOk: number;
  sessionTotal: number;
  settings: OwlSettings;
}

const UNLOCK_THRESHOLDS = [50, 100] as const;

export class OwlSession {
  readonly rng: Rng;
  phase: OwlPhase = "menu";
  activityId: ActivityId | null = null;
  difficulty: Difficulty = 1;
  blink: BlinkPatternActivity | null = null;
  firefly: FireflyActivity | null = null;
  match: ExpressionMatchActivity | null = null;
  totalScore = 0;
  roundsPlayed = 0;
  mood: Mood = "calm";
  idleMs = 0;
  sessionOk = 0;
  sessionTotal = 0;
  settings: OwlSettings = {
    muted: true,
    reducedMotion: false,
    palette: "ember",
    quietMode: true,
  };

  constructor(seed: string | number = "owl-companion", snapshot?: OwlSnapshot) {
    this.rng = new Rng(seed);
    if (snapshot !== undefined) this.applySnapshot(snapshot);
  }

  get unlocks(): readonly number[] {
    return UNLOCK_THRESHOLDS.filter((threshold) => this.totalScore >= threshold);
  }

  startActivity(activityId: ActivityId, difficulty: Difficulty): void {
    this.activityId = activityId;
    this.difficulty = difficulty;
    this.blink =
      activityId === "blink"
        ? new BlinkPatternActivity(difficulty, this.rng)
        : null;
    this.firefly =
      activityId === "firefly"
        ? new FireflyActivity(difficulty, this.rng)
        : null;
    this.match =
      activityId === "match"
        ? new ExpressionMatchActivity(difficulty, this.rng)
        : null;
    this.phase = "playing";
    this.idleMs = 0;
    this.sessionOk = 0;
    this.sessionTotal = 0;
  }

  respond(eye: Eye): void {
    if (this.activityId !== "blink" || this.blink === null) return;
    const result = this.blink.tap(eye);
    this.record(result.correct, 1);
    if (result.complete) this.finishRound();
  }

  tapAt(x: number, y: number): void {
    if (this.activityId !== "firefly" || this.firefly === null) return;
    const result = this.firefly.tap(x, y);
    this.record(result.hit, 1);
  }

  choose(choice: number): void {
    if (this.activityId !== "match" || this.match === null) return;
    const result = this.match.tap(choice);
    this.record(result.correct, 1);
    if (result.complete) this.finishRound();
  }

  /** Advance a finished round into the next round of the same activity. */
  nextRound(): void {
    if (this.phase !== "result" || this.activityId === null) return;
    if (this.activityId === "blink") {
      this.blink?.startNextRound();
    } else if (this.activityId === "firefly") {
      this.firefly?.startNextRound();
    } else if (this.activityId === "match") {
      this.match?.startNextRound();
    }
    this.sessionOk = 0;
    this.sessionTotal = 0;
    this.phase = "playing";
  }

  private record(ok: boolean, total: number): void {
    if (total === 0) return;
    this.sessionOk += ok ? 1 : 0;
    this.sessionTotal += total;
  }

  private finishRound(): void {
    const ratio = this.sessionTotal === 0 ? 0 : this.sessionOk / this.sessionTotal;
    this.mood = ratio >= 0.8 ? "happy" : ratio >= 0.4 ? "calm" : "focus";
    const score =
      (this.blink?.score ?? 0) + (this.firefly?.score ?? 0) + (this.match?.score ?? 0);
    this.totalScore += score;
    if (this.blink !== null) this.blink.score = 0;
    if (this.firefly !== null) this.firefly.score = 0;
    if (this.match !== null) this.match.score = 0;
    this.roundsPlayed += 1;
    this.phase = "result";
  }

  advance(deltaMs: number): void {
    const step = Math.min(Math.max(0, deltaMs), 250);
    this.firefly?.advance(step);
    if (
      this.firefly?.phase === "result" &&
      this.activityId === "firefly" &&
      this.phase === "playing"
    ) {
      this.finishRound();
      return;
    }
    if (this.phase === "quiet") return;
    this.idleMs += step;
    if (this.idleMs >= QUIET_AFTER_MS && this.phase !== "playing" && this.settings.quietMode) {
      this.phase = "quiet";
    }
  }

  wake(): void {
    this.idleMs = 0;
    if (this.phase === "quiet") this.phase = "menu";
  }

  snapshot(): OwlSnapshot {
    return {
      phase: this.phase,
      rngState: this.rng.getState(),
      activityId: this.activityId,
      difficulty: this.difficulty,
      blink: this.blink?.snapshot() ?? null,
      firefly: this.firefly?.snapshot() ?? null,
      match: this.match?.snapshot() ?? null,
      totalScore: this.totalScore,
      roundsPlayed: this.roundsPlayed,
      mood: this.mood,
      idleMs: this.idleMs,
      sessionOk: this.sessionOk,
      sessionTotal: this.sessionTotal,
      settings: { ...this.settings },
    };
  }

  applySnapshot(snapshot: OwlSnapshot): void {
    this.phase = snapshot.phase;
    this.rng.setState(snapshot.rngState);
    this.activityId = snapshot.activityId;
    this.difficulty = snapshot.difficulty;
    this.blink =
      snapshot.blink === null
        ? null
        : new BlinkPatternActivity(this.difficulty, this.rng, snapshot.blink);
    this.firefly =
      snapshot.firefly === null
        ? null
        : new FireflyActivity(this.difficulty, this.rng, snapshot.firefly);
    this.match =
      snapshot.match === null
        ? null
        : new ExpressionMatchActivity(this.difficulty, this.rng, snapshot.match);
    this.totalScore = snapshot.totalScore;
    this.roundsPlayed = snapshot.roundsPlayed;
    this.mood = snapshot.mood;
    this.idleMs = snapshot.idleMs;
    this.sessionOk = snapshot.sessionOk;
    this.sessionTotal = snapshot.sessionTotal;
    this.settings = { ...snapshot.settings };
  }
}
