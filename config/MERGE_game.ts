// MERGE NOTE: in your real repo, add the exports below into your existing config/game.ts.
export type Level = "mudah" | "sedang" | "sulit" | "mini7" | "mini9";
export const LEVELS: readonly Level[] = ["mudah", "sedang", "sulit", "mini7", "mini9"];

export const MAX_HINTS_PER_PUZZLE = 3; // CONFIG: checks + letter reveals + word reveals share this

export const BASE_SCORE: Record<Level, number> = {
  mudah: 1000,
  sedang: 1500,
  sulit: 2000,
  mini7: 400,
  mini9: 600,
};

export const SCORE = {
  timePenaltyPerSecond: 1,
  timePenaltyMaxRatio: 0.6,
  checkPenalty: 20,
  letterRevealPenalty: 30,
  wordRevealPenalty: 100,
  minScore: 100,
} as const;

// CONFIG: shortest plausible solve time per level (seconds). Anything faster is raised to this.
export const MIN_PLAUSIBLE_SECONDS: Record<Level, number> = {
  mudah: 60,
  sedang: 90,
  sulit: 120,
  mini7: 10,
  mini9: 20,
};

export const MINI_SCORED_PER_DAY = 5; // CONFIG

export const LEVEL_LABEL: Record<Level, string> = {
  mudah: "Mudah",
  sedang: "Sedang",
  sulit: "Sulit",
  mini7: "Mini 7x7",
  mini9: "Mini 9x9",
};

export const RATE_LIMIT = {
  check: { max: 30, windowMs: 60_000 },
  hint: { max: 20, windowMs: 60_000 },
  finish: { max: 20, windowMs: 60_000 },
} as const;
