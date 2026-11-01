export type ActivityId = "blink" | "firefly" | "match";
export type Difficulty = 1 | 2 | 3 | 4 | 5;
export type Mood = "calm" | "focus" | "happy";
export type PaletteId = "ember" | "moss";
export type Eye = 0 | 1 | 2; // left eye, right eye, both eyes

export const DIFFICULTIES: readonly Difficulty[] = [1, 2, 3, 4, 5];

export function isDifficulty(value: unknown): value is Difficulty {
  return (DIFFICULTIES as readonly unknown[]).includes(value);
}

export function isActivityId(value: unknown): value is ActivityId {
  return value === "blink" || value === "firefly" || value === "match";
}
