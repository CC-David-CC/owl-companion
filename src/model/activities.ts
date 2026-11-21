import { Rng } from "./rng.ts";
import type { Difficulty, Eye } from "./types.ts";

/** Active time is the only clock; wall-clock stalls never earn or lose points. */
export const QUIET_AFTER_MS = 60_000;

export interface BlinkState {
  round: number;
  pattern: Eye[];
  inputIndex: number;
  correctSteps: number;
  score: number;
  phase: "playing" | "result";
}

export interface BlinkTapResult {
  correct: boolean;
  complete: boolean;
  score: number;
}

export class BlinkPatternActivity {
  round = 1;
  phase: "playing" | "result" = "playing";
  pattern: Eye[] = [];
  inputIndex = 0;
  correctSteps = 0;
  score = 0;
  private readonly difficulty: Difficulty;
  private readonly rng: Rng;

  constructor(
    difficulty: Difficulty,
    rng: Rng,
    state?: BlinkState,
  ) {
    this.difficulty = difficulty;
    this.rng = rng;
    if (state !== undefined) {
      this.applyState(state);
    } else {
      this.nextRound();
    }
  }

  static patternLength(difficulty: Difficulty): number {
    return difficulty + 1;
  }

  static intervalMs(difficulty: Difficulty): number {
    return [650, 600, 550, 500, 450][difficulty - 1];
  }

  private nextRound(): void {
    const length = BlinkPatternActivity.patternLength(this.difficulty);
    this.pattern = Array.from({ length }, () => this.rng.int(3) as Eye);
    this.inputIndex = 0;
    this.correctSteps = 0;
    this.phase = "playing";
  }

  tap(eye: Eye): BlinkTapResult {
    if (this.phase !== "playing") {
      return { correct: false, complete: false, score: this.score };
    }
    if (eye === this.pattern[this.inputIndex]) {
      this.correctSteps += 1;
      this.inputIndex += 1;
      if (this.inputIndex === this.pattern.length) {
        this.score += this.correctSteps * 5 + 20;
        this.phase = "result";
        this.round += 1;
        return { correct: true, complete: true, score: this.score };
      }
      return { correct: true, complete: false, score: this.score };
    }
    this.score += this.correctSteps * 5;
    this.phase = "result";
    this.round += 1;
    return { correct: false, complete: true, score: this.score };
  }

  startNextRound(): void {
    if (this.phase === "result") this.nextRound();
  }

  snapshot(): BlinkState {
    return {
      round: this.round,
      pattern: [...this.pattern],
      inputIndex: this.inputIndex,
      correctSteps: this.correctSteps,
      score: this.score,
      phase: this.phase,
    };
  }

  applyState(state: BlinkState): void {
    this.round = state.round;
    this.pattern = [...state.pattern];
    this.inputIndex = state.inputIndex;
    this.correctSteps = state.correctSteps;
    this.score = state.score;
    this.phase = state.phase;
  }
}

export interface FireflyTarget {
  x: number; // 0..100 logical space
  y: number;
  caught: boolean;
}

export interface FireflyState {
  round: number;
  stepIndex: number;
  stepRemainingMs: number;
  targets: FireflyTarget[];
  score: number;
  phase: "playing" | "result";
}

export class FireflyActivity {
  round = 1;
  stepIndex = 0;
  stepRemainingMs = 0;
  targets: FireflyTarget[] = [];
  score = 0;
  phase: "playing" | "result" = "playing";
  private readonly difficulty: Difficulty;
  private readonly rng: Rng;

  constructor(
    difficulty: Difficulty,
    rng: Rng,
    state?: FireflyState,
  ) {
    this.difficulty = difficulty;
    this.rng = rng;
    if (state !== undefined) {
      this.applyState(state);
    } else {
      this.nextRound();
    }
  }

  static stepDurationMs(difficulty: Difficulty): number {
    return [900, 820, 740, 660, 580][difficulty - 1];
  }

  static radius = 12; // logical units out of 100

  private nextRound(): void {
    const count = 4 + this.difficulty;
    this.targets = Array.from({ length: count }, () => ({
      x: 15 + this.rng.int(71),
      y: 15 + this.rng.int(71),
      caught: false,
    }));
    this.stepIndex = 0;
    this.stepRemainingMs = FireflyActivity.stepDurationMs(this.difficulty);
    this.phase = "playing";
  }

  get currentTarget(): FireflyTarget | null {
    return this.phase === "playing" ? this.targets[this.stepIndex] ?? null : null;
  }

  advance(deltaMs: number): void {
    if (this.phase !== "playing") return;
    const step = Math.min(Math.max(0, deltaMs), 250);
    this.stepRemainingMs -= step;
    while (this.stepRemainingMs <= 0) {
      this.stepIndex += 1;
      if (this.stepIndex >= this.targets.length) {
        this.score += 20;
        this.phase = "result";
        this.round += 1;
        return;
      }
      this.stepRemainingMs += FireflyActivity.stepDurationMs(this.difficulty);
    }
  }

  tap(x: number, y: number): { hit: boolean; score: number } {
    const target = this.currentTarget;
    if (target === null || target.caught) return { hit: false, score: this.score };
    const dx = x - target.x;
    const dy = y - target.y;
    if (Math.sqrt(dx * dx + dy * dy) <= FireflyActivity.radius) {
      target.caught = true;
      this.score += 10;
      return { hit: true, score: this.score };
    }
    return { hit: false, score: this.score };
  }

  startNextRound(): void {
    if (this.phase === "result") this.nextRound();
  }

  snapshot(): FireflyState {
    return {
      round: this.round,
      stepIndex: this.stepIndex,
      stepRemainingMs: this.stepRemainingMs,
      targets: this.targets.map((target) => ({ ...target })),
      score: this.score,
      phase: this.phase,
    };
  }

  applyState(state: FireflyState): void {
    this.round = state.round;
    this.stepIndex = state.stepIndex;
    this.stepRemainingMs = state.stepRemainingMs;
    this.targets = state.targets.map((target) => ({ ...target }));
    this.score = state.score;
    this.phase = state.phase;
  }
}

export interface MatchState {
  round: number;
  target: number; // expression id 0..2
  options: number[];
  score: number;
  phase: "playing" | "result";
}

export class ExpressionMatchActivity {
  round = 1;
  target = 0;
  options: number[] = [];
  score = 0;
  phase: "playing" | "result" = "playing";
  private readonly difficulty: Difficulty;
  private readonly rng: Rng;

  constructor(
    difficulty: Difficulty,
    rng: Rng,
    state?: MatchState,
  ) {
    this.difficulty = difficulty;
    this.rng = rng;
    if (state !== undefined) {
      this.applyState(state);
    } else {
      this.nextRound();
    }
  }

  static optionCount(difficulty: Difficulty): number {
    return [3, 4, 4, 5, 6][difficulty - 1];
  }

  private nextRound(): void {
    const count = ExpressionMatchActivity.optionCount(this.difficulty);
    this.target = this.rng.int(3);
    const pool = [0, 1, 2];
    while (pool.length < count) pool.push(this.rng.int(3));
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = this.rng.int(i + 1);
      const a = pool[i];
      pool[i] = pool[j];
      pool[j] = a;
    }
    if (!pool.includes(this.target)) pool[this.rng.int(pool.length)] = this.target;
    this.options = pool;
    this.phase = "playing";
  }

  tap(choice: number): { correct: boolean; score: number; complete: boolean } {
    if (this.phase !== "playing") return { correct: false, score: this.score, complete: false };
    const correct = choice === this.target;
    if (correct) this.score += 15;
    this.phase = "result";
    this.round += 1;
    return { correct, score: this.score, complete: true };
  }

  startNextRound(): void {
    if (this.phase === "result") this.nextRound();
  }

  snapshot(): MatchState {
    return {
      round: this.round,
      target: this.target,
      options: [...this.options],
      score: this.score,
      phase: this.phase,
    };
  }

  applyState(state: MatchState): void {
    this.round = state.round;
    this.target = state.target;
    this.options = [...state.options];
    this.score = state.score;
    this.phase = state.phase;
  }
}
