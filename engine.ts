import { cellKey, normalizeCell, parseKey } from "@/lib/session/cells";
import type { CellKey, CellMap, Direction, SolutionEntry } from "@/lib/session/types";

/** key -> correct letter. Server-side only: never send this to the browser. */
export type SolutionMap = Map<CellKey, string>;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function normalizeDirection(d: unknown): Direction | null {
  if (d === "across" || d === "mendatar") return "across";
  if (d === "down" || d === "menurun") return "down";
  return null;
}

/** ASSUMPTION (see DECISIONS): puzzle_sessions.solution = { entries: [{number,direction,row,col,length,word}] } */
export function readSolutionEntries(raw: unknown): SolutionEntry[] {
  if (!isRecord(raw) || !Array.isArray(raw.entries)) return [];
  const out: SolutionEntry[] = [];
  for (const e of raw.entries) {
    if (!isRecord(e)) continue;
    const direction = normalizeDirection(e.direction);
    if (
      !direction ||
      typeof e.number !== "number" ||
      typeof e.row !== "number" ||
      typeof e.col !== "number" ||
      typeof e.word !== "string"
    ) {
      continue;
    }
    out.push({
      number: e.number,
      direction,
      row: e.row,
      col: e.col,
      length: e.word.length,
      word: e.word.toUpperCase(),
    });
  }
  return out;
}

export function buildSolutionMap(entries: SolutionEntry[]): SolutionMap {
  const map: SolutionMap = new Map();
  for (const e of entries) {
    for (let i = 0; i < e.word.length; i++) {
      const r = e.direction === "down" ? e.row + i : e.row;
      const c = e.direction === "across" ? e.col + i : e.col;
      map.set(cellKey(r, c), e.word[i]);
    }
  }
  return map;
}

export function entryCells(e: SolutionEntry): CellKey[] {
  const keys: CellKey[] = [];
  for (let i = 0; i < e.word.length; i++) {
    keys.push(
      cellKey(e.direction === "down" ? e.row + i : e.row, e.direction === "across" ? e.col + i : e.col),
    );
  }
  return keys;
}

export interface CheckOutcome {
  wrongCells: CellKey[];
  skippedPencil: number;
  checkedCount: number;
}

/** Cek: compares ink letters only. Pencil letters are skipped, never marked wrong (PRD 7.3 / 18.4). */
export function checkCells(solution: SolutionMap, cells: CellMap): CheckOutcome {
  const wrongCells: CellKey[] = [];
  let skippedPencil = 0;
  let checkedCount = 0;
  for (const [key, raw] of Object.entries(cells)) {
    const expected = solution.get(key);
    if (expected === undefined) continue; // blocked or out of grid
    const cell = normalizeCell(raw);
    if (!cell) continue;
    if (cell.pencil) {
      skippedPencil++;
      continue;
    }
    checkedCount++;
    if (cell.letter !== expected) wrongCells.push(key);
  }
  return { wrongCells, skippedPencil, checkedCount };
}

export interface SubmissionOutcome {
  correct: boolean;
  wrongCells: CellKey[];
  emptyCount: number;
}

/** Finish: pencil is treated as ink (PRD 7.5). Empty cells make the grid incorrect. */
export function evaluateSubmission(solution: SolutionMap, cells: CellMap): SubmissionOutcome {
  const wrongCells: CellKey[] = [];
  let emptyCount = 0;
  for (const [key, expected] of solution) {
    const cell = normalizeCell(cells[key]);
    if (!cell) emptyCount++;
    else if (cell.letter !== expected) wrongCells.push(key);
  }
  return { correct: wrongCells.length === 0 && emptyCount === 0, wrongCells, emptyCount };
}

export type HintTarget =
  | { type: "letter"; row: number; col: number }
  | { type: "word"; number: number; direction: Direction };

export type HintResolution =
  | { ok: true; reveal: Record<CellKey, string> }
  | { ok: false; reason: "BLOCKED_CELL" | "NO_SUCH_WORD" | "ALREADY_REVEALED" };

/**
 * Decide which cells a hint reveals. Rejections do not consume a hint.
 * Cells already locked by an earlier reveal are not revealed (or charged) twice.
 */
export function resolveHint(
  entries: SolutionEntry[],
  solution: SolutionMap,
  revealed: ReadonlySet<CellKey>,
  target: HintTarget,
): HintResolution {
  if (target.type === "letter") {
    const key = cellKey(target.row, target.col);
    const letter = solution.get(key);
    if (letter === undefined) return { ok: false, reason: "BLOCKED_CELL" };
    if (revealed.has(key)) return { ok: false, reason: "ALREADY_REVEALED" };
    return { ok: true, reveal: { [key]: letter } };
  }
  const entry = entries.find((e) => e.number === target.number && e.direction === target.direction);
  if (!entry) return { ok: false, reason: "NO_SUCH_WORD" };
  const reveal: Record<CellKey, string> = {};
  for (const key of entryCells(entry)) {
    const letter = solution.get(key);
    if (letter !== undefined && !revealed.has(key)) reveal[key] = letter;
  }
  if (Object.keys(reveal).length === 0) return { ok: false, reason: "ALREADY_REVEALED" };
  return { ok: true, reveal };
}

/** Parse + range-check keys sent by the client; unknown keys are dropped. */
export function sanitizeCells(cells: CellMap, solution: SolutionMap): CellMap {
  const out: CellMap = {};
  for (const [key, v] of Object.entries(cells)) {
    if (!parseKey(key) || !solution.has(key)) continue;
    out[key] = v;
  }
  return out;
}
