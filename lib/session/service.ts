import { MAX_HINTS_PER_PUZZLE, MINI_SCORED_PER_DAY } from "@/config/game";
import type { Level } from "@/config/game";
import { ApiError, errors } from "@/lib/api/errors";
import {
  buildSolutionMap,
  checkCells,
  evaluateSubmission,
  readSolutionEntries,
  resolveHint,
  sanitizeCells,
} from "@/lib/puzzle/engine";
import type { HintTarget } from "@/lib/puzzle/engine";
import { computeScore, resolveElapsed, totalHints } from "@/lib/scoring/score";
import { wibDate, wibDayBounds } from "@/lib/time/wib";
import { normalizeCell, readProgress } from "./cells";
import type { PuzzleRepo } from "./repo";
import type {
  CellKey,
  CellMap,
  HintCounts,
  RankInfo,
  ScoreRow,
  SessionRow,
} from "./types";

export interface Actor {
  userId: string | null;
}

export interface Deps {
  repo: PuzzleRepo;
  now?: () => Date;
}

const CAS_RETRIES = 4;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

async function load(repo: PuzzleRepo, id: string, actor: Actor): Promise<SessionRow> {
  const row = await repo.getSession(id);
  if (!row) throw errors.notFound();
  // Guest sessions (user_id null) are protected by their unguessable uuid.
  if (row.userId && row.userId !== actor.userId) throw errors.forbidden();
  return row;
}

function requireActive(row: SessionRow): void {
  if (row.status !== "active") throw errors.notActive();
}

function requireHintBudget(h: HintCounts): void {
  if (totalHints(h) >= MAX_HINTS_PER_PUZZLE) throw errors.hintLimit(MAX_HINTS_PER_PUZZLE);
}

function hintsLeft(h: HintCounts): number {
  return Math.max(0, MAX_HINTS_PER_PUZZLE - totalHints(h));
}

/** Load -> compute -> compare-and-swap, retrying when an autosave wrote in between. */
async function mutate<T>(
  repo: PuzzleRepo,
  id: string,
  actor: Actor,
  step: (row: SessionRow) => {
    patch: Parameters<PuzzleRepo["saveIfUnchanged"]>[2];
    result: (saved: SessionRow) => T;
  },
): Promise<T> {
  for (let attempt = 0; attempt < CAS_RETRIES; attempt++) {
    const row = await load(repo, id, actor);
    requireActive(row);
    const { patch, result } = step(row);
    const saved = await repo.saveIfUnchanged(id, row.updatedAt, patch);
    if (saved) return result(saved);
  }
  throw errors.busy();
}

/* ------------------------------ Session 8 ------------------------------ */

export interface CheckResult {
  wrongCells: CellKey[];
  skippedPencil: number;
  hints: HintState;
}

export interface HintState extends HintCounts {
  total: number;
  max: number;
  left: number;
}

export function hintState(h: HintCounts): HintState {
  return { ...h, total: totalHints(h), max: MAX_HINTS_PER_PUZZLE, left: hintsLeft(h) };
}

export async function checkPuzzle(deps: Deps, id: string, actor: Actor, cells: CellMap): Promise<CheckResult> {
  return mutate(deps.repo, id, actor, (row) => {
    requireHintBudget(row.hintsUsed);
    const solution = buildSolutionMap(readSolutionEntries(row.solution));
    const outcome = checkCells(solution, sanitizeCells(cells, solution));
    if (outcome.checkedCount === 0) {
      throw new ApiError(400, "NOTHING_TO_CHECK", "Belum ada huruf tinta untuk dicek. Cek tidak dihitung.", {
        skippedPencil: outcome.skippedPencil,
      });
    }
    const hintsUsed: HintCounts = { ...row.hintsUsed, checks: row.hintsUsed.checks + 1 };
    return {
      patch: { hintsUsed },
      result: () => ({
        wrongCells: outcome.wrongCells,
        skippedPencil: outcome.skippedPencil,
        hints: hintState(hintsUsed),
      }),
    };
  });
}

export interface HintResult {
  revealed: Record<CellKey, string>; // only the hinted cells, never the whole solution
  hints: HintState;
}

const HINT_REJECTIONS = {
  BLOCKED_CELL: "Pilih kotak yang berisi huruf dulu.",
  NO_SUCH_WORD: "Pilih kata yang ingin dibuka dulu.",
  ALREADY_REVEALED: "Bagian ini sudah terbuka. Bantuan tidak dihitung.",
} as const;

export async function useHint(deps: Deps, id: string, actor: Actor, target: HintTarget): Promise<HintResult> {
  return mutate(deps.repo, id, actor, (row) => {
    requireHintBudget(row.hintsUsed);
    const entries = readSolutionEntries(row.solution);
    const solution = buildSolutionMap(entries);
    const progress = readProgress(row.progress);
    const resolved = resolveHint(entries, solution, new Set(progress.revealed), target);
    if (!resolved.ok) {
      throw new ApiError(400, resolved.reason, HINT_REJECTIONS[resolved.reason]);
    }
    // Hints write ink and overwrite any pencil letter in the affected cells (PRD 18.4).
    const cells: CellMap = { ...progress.cells };
    for (const [key, letter] of Object.entries(resolved.reveal)) {
      cells[key] = { letter, pencil: false };
    }
    const revealed = Array.from(new Set([...progress.revealed, ...Object.keys(resolved.reveal)]));
    const hintsUsed: HintCounts =
      target.type === "letter"
        ? { ...row.hintsUsed, letters: row.hintsUsed.letters + 1 }
        : { ...row.hintsUsed, words: row.hintsUsed.words + 1 };
    const base = isRecord(row.progress) ? row.progress : {};
    return {
      patch: { hintsUsed, progress: { ...base, cells, revealed } },
      result: () => ({ revealed: resolved.reveal, hints: hintState(hintsUsed) }),
    };
  });
}

/* ------------------------------ Session 9 ------------------------------ */

export type NotCountedReason = "guest" | "daily_repeat" | "mini_cap";

export interface PuzzleResult {
  status: "completed";
  level: Level;
  isDaily: boolean;
  score: number;
  elapsedSeconds: number;
  hints: HintState;
  countsForLeaderboard: boolean;
  notCountedReason: NotCountedReason | null;
  rank: RankInfo | null;
}

export type FinishResult =
  | { correct: false; wrongCells: CellKey[]; emptyCount: number }
  | ({ correct: true } & PuzzleResult);

async function buildResult(repo: PuzzleRepo, row: SessionRow, now: Date): Promise<PuzzleResult> {
  const scoreRow = await repo.getScoreForSession(row.id);
  const score = scoreRow?.score ?? computeScore(row.level, row.elapsedSeconds, row.hintsUsed);
  const isMini = row.level === "mini7" || row.level === "mini9";

  let notCountedReason: NotCountedReason | null = null;
  if (!row.userId) notCountedReason = "guest";
  else if (!scoreRow && row.isDaily) notCountedReason = "daily_repeat";
  else if (scoreRow && !scoreRow.countsForLeaderboard) notCountedReason = isMini ? "mini_cap" : null;

  const countsForLeaderboard = Boolean(scoreRow?.countsForLeaderboard);

  let rank: RankInfo | null = null;
  if (row.userId && scoreRow && countsForLeaderboard) {
    const period: RankInfo["period"] = row.isDaily ? "daily" : "weekly";
    const position = await repo.getRank(row.userId, period, row.dailyDate, now);
    if (position !== null) rank = { period, position };
  }

  return {
    status: "completed",
    level: row.level,
    isDaily: row.isDaily,
    score,
    elapsedSeconds: row.elapsedSeconds,
    hints: hintState(row.hintsUsed),
    countsForLeaderboard,
    notCountedReason,
    rank,
  };
}

export async function finishPuzzle(
  deps: Deps,
  id: string,
  actor: Actor,
  input: { cells: CellMap; elapsedSeconds?: number },
): Promise<FinishResult> {
  const now = (deps.now ?? (() => new Date()))();
  const existing = await load(deps.repo, id, actor);

  // Idempotent: finishing twice returns the stored result and never scores twice.
  if (existing.status === "completed") {
    return { correct: true, ...(await buildResult(deps.repo, existing, now)) };
  }
  requireActive(existing);

  const solution = buildSolutionMap(readSolutionEntries(existing.solution));
  const cells = sanitizeCells(input.cells, solution);
  const outcome = evaluateSubmission(solution, cells);
  if (!outcome.correct) {
    return { correct: false, wrongCells: outcome.wrongCells, emptyCount: outcome.emptyCount };
  }

  const finished = await mutate(deps.repo, id, actor, (row) => {
    const progress = readProgress(row.progress);
    const elapsed = resolveElapsed({
      level: row.level,
      startedAt: new Date(row.startedAt),
      finishedAt: now,
      reportedSeconds: Math.max(row.elapsedSeconds, input.elapsedSeconds ?? 0),
      pausedSeconds: progress.pausedSeconds,
    });
    // On submit every pencil letter becomes ink (PRD 7.5).
    const inked: CellMap = {};
    for (const key of solution.keys()) {
      const c = normalizeCell(cells[key]);
      if (c) inked[key] = { letter: c.letter, pencil: false };
    }
    const base = isRecord(row.progress) ? row.progress : {};
    return {
      patch: {
        status: "completed" as const,
        finishedAt: now.toISOString(),
        elapsedSeconds: elapsed,
        progress: { ...base, cells: inked },
      },
      result: (saved: SessionRow) => saved,
    };
  }).catch(async (err: unknown) => {
    // Lost a race with a concurrent finish: return what the winner stored.
    if (err instanceof ApiError && err.code === "NOT_ACTIVE") {
      const again = await load(deps.repo, id, actor);
      if (again.status === "completed") return again;
    }
    throw err;
  });

  if (finished.userId) await recordScore(deps.repo, finished, now);
  return { correct: true, ...(await buildResult(deps.repo, finished, now)) };
}

async function recordScore(repo: PuzzleRepo, row: SessionRow, now: Date): Promise<void> {
  if (!row.userId) return;
  if (await repo.getScoreForSession(row.id)) return; // already recorded

  let counts = true;
  if (row.isDaily && row.dailyDate) {
    // Only the first completed daily attempt is scored (PRD 8).
    if (await repo.hasDailyScore(row.userId, row.dailyDate)) return;
  } else if (row.level === "mini7" || row.level === "mini9") {
    const { start, end } = wibDayBounds(now);
    counts = (await repo.countScoredMini(row.userId, start, end)) < MINI_SCORED_PER_DAY;
  }

  const score: ScoreRow = {
    userId: row.userId,
    sessionId: row.id,
    level: row.level,
    score: computeScore(row.level, row.elapsedSeconds, row.hintsUsed),
    elapsedSeconds: row.elapsedSeconds,
    hintsTotal: totalHints(row.hintsUsed),
    isDaily: row.isDaily,
    dailyDate: row.isDaily ? (row.dailyDate ?? wibDate(now)) : null,
    countsForLeaderboard: counts,
    completedAt: now.toISOString(),
  };
  await repo.insertScore(score); // "duplicate" (daily race) is fine: first one wins
}

export interface GiveUpResult {
  solution: Record<CellKey, string>;
}

export async function giveUpPuzzle(deps: Deps, id: string, actor: Actor): Promise<GiveUpResult> {
  const now = (deps.now ?? (() => new Date()))();
  return mutate(deps.repo, id, actor, (row) => {
    const solution = buildSolutionMap(readSolutionEntries(row.solution));
    return {
      // No score is recorded for a give-up (PRD 7.5).
      patch: { status: "gave_up" as const, finishedAt: now.toISOString() },
      result: () => ({ solution: Object.fromEntries(solution) }),
    };
  });
}

export type ResultView = PuzzleResult | { status: "gave_up"; level: Level; isDaily: boolean } | { status: "active" };

export async function getResult(deps: Deps, id: string, actor: Actor): Promise<ResultView> {
  const now = (deps.now ?? (() => new Date()))();
  const row = await load(deps.repo, id, actor);
  if (row.status === "active") return { status: "active" };
  if (row.status === "gave_up") return { status: "gave_up", level: row.level, isDaily: row.isDaily };
  return buildResult(deps.repo, row, now);
}
