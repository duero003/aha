import type { CellKey, CellMap, ProgressCell, RawCell } from "./types";

export const cellKey = (row: number, col: number): CellKey => `${row},${col}`;

export function parseKey(key: CellKey): { row: number; col: number } | null {
  const m = /^(\d{1,3}),(\d{1,3})$/.exec(key);
  if (!m) return null;
  return { row: Number(m[1]), col: Number(m[2]) };
}

// Every read of a progress cell must go through this (PRD 18.5).
export function normalizeCell(c: RawCell | undefined | null): ProgressCell | null {
  if (!c) return null;
  const cell: ProgressCell = typeof c === "string" ? { letter: c, pencil: false } : c;
  if (!cell.letter) return null;
  return { letter: cell.letter.toUpperCase(), pencil: Boolean(cell.pencil) };
}

export interface StoredProgress {
  cells: CellMap;
  revealed: CellKey[]; // locked cells (hint-revealed)
  pausedSeconds: number;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function readProgress(raw: unknown): StoredProgress {
  const out: StoredProgress = { cells: {}, revealed: [], pausedSeconds: 0 };
  if (!isRecord(raw)) return out;
  if (isRecord(raw.cells)) {
    for (const [k, v] of Object.entries(raw.cells)) {
      if (typeof v === "string") out.cells[k] = v;
      else if (isRecord(v) && typeof v.letter === "string") {
        out.cells[k] = { letter: v.letter, pencil: v.pencil === true };
      }
    }
  }
  if (Array.isArray(raw.revealed)) {
    out.revealed = raw.revealed.filter((k): k is string => typeof k === "string");
  }
  if (typeof raw.pausedSeconds === "number" && Number.isFinite(raw.pausedSeconds)) {
    out.pausedSeconds = Math.max(0, Math.floor(raw.pausedSeconds));
  }
  return out;
}

/**
 * Use this inside POST /api/puzzle/:id/progress (session 5) so autosave can never
 * overwrite hint-revealed (locked) cells.
 */
export function protectRevealed(incoming: CellMap, stored: StoredProgress): CellMap {
  const out: CellMap = { ...incoming };
  for (const key of stored.revealed) {
    const locked = stored.cells[key];
    if (locked !== undefined) out[key] = locked;
  }
  return out;
}
