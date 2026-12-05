import { BASE_SCORE, MIN_PLAUSIBLE_SECONDS, SCORE } from "@/config/game";
import type { Level } from "@/config/game";
import type { HintCounts } from "@/lib/session/types";

export function totalHints(h: HintCounts): number {
  return h.checks + h.letters + h.words;
}

/** PRD 7.5:
 *  timePenalty = min(elapsed * 1, base * 0.6)
 *  hintPenalty = checks*20 + letters*30 + words*100
 *  score = max(100, base - timePenalty - hintPenalty)
 */
export function computeScore(level: Level, elapsedSeconds: number, hints: HintCounts): number {
  const base = BASE_SCORE[level];
  const timePenalty = Math.min(
    Math.max(0, elapsedSeconds) * SCORE.timePenaltyPerSecond,
    base * SCORE.timePenaltyMaxRatio,
  );
  const hintPenalty =
    hints.checks * SCORE.checkPenalty +
    hints.letters * SCORE.letterRevealPenalty +
    hints.words * SCORE.wordRevealPenalty;
  return Math.max(SCORE.minScore, Math.round(base - timePenalty - hintPenalty));
}

export interface ElapsedInput {
  level: Level;
  startedAt: Date;
  finishedAt: Date;
  /** elapsed reported by the client through autosave / finish (untrusted) */
  reportedSeconds: number;
  /** total pause time reported through progress saves (untrusted) */
  pausedSeconds: number;
}

/**
 * Server-authoritative elapsed time (PRD 7.5): trust but clamp.
 *  - upper bound: wall clock (finished_at - started_at)
 *  - lower bound: wall clock - reported pause
 *  - never below the level's minimum plausible time
 */
export function resolveElapsed(i: ElapsedInput): number {
  const wall = Math.max(0, Math.floor((i.finishedAt.getTime() - i.startedAt.getTime()) / 1000));
  const lower = Math.max(0, wall - Math.max(0, i.pausedSeconds));
  const clamped = Math.min(wall, Math.max(lower, Math.max(0, Math.floor(i.reportedSeconds))));
  return Math.max(MIN_PLAUSIBLE_SECONDS[i.level], clamped);
}
