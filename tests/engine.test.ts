import { describe, expect, it } from "vitest";
import {
  buildSolutionMap,
  checkCells,
  evaluateSubmission,
  readSolutionEntries,
  resolveHint,
} from "@/lib/puzzle/engine";
import { ENTRIES, CORRECT } from "./helpers";

const entries = readSolutionEntries({ entries: ENTRIES });
const sol = buildSolutionMap(entries);

describe("checkCells", () => {
  it("flags wrong ink and skips pencil", () => {
    const r = checkCells(sol, {
      "0,0": "K",
      "0,1": "X",
      "0,2": { letter: "Z", pencil: true },
      "9,9": "Q",
    });
    expect(r.wrongCells).toEqual(["0,1"]);
    expect(r.skippedPencil).toBe(1);
    expect(r.checkedCount).toBe(2);
  });
  it("accepts legacy string cells as ink", () => {
    expect(checkCells(sol, { "0,0": "k" }).wrongCells).toEqual([]);
  });
});

describe("evaluateSubmission", () => {
  it("is correct when full; pencil counts as ink", () => {
    const cells = { ...CORRECT, "0,1": { letter: "U", pencil: true } };
    expect(evaluateSubmission(sol, cells).correct).toBe(true);
  });
  it("reports wrong and empty cells", () => {
    const cells = { ...CORRECT, "0,1": "X" };
    delete (cells as Record<string, unknown>)["3,0"];
    const r = evaluateSubmission(sol, cells);
    expect(r.correct).toBe(false);
    expect(r.wrongCells).toEqual(["0,1"]);
    expect(r.emptyCount).toBe(1);
  });
});

describe("resolveHint", () => {
  it("rejects blocked cells and unknown words without consuming", () => {
    expect(resolveHint(entries, sol, new Set(), { type: "letter", row: 1, col: 1 })).toEqual({
      ok: false,
      reason: "BLOCKED_CELL",
    });
    expect(resolveHint(entries, sol, new Set(), { type: "word", number: 9, direction: "down" })).toEqual({
      ok: false,
      reason: "NO_SUCH_WORD",
    });
  });
  it("reveals only unrevealed letters of a word", () => {
    const r = resolveHint(entries, sol, new Set(["0,0"]), { type: "word", number: 1, direction: "across" });
    expect(r).toEqual({ ok: true, reveal: { "0,1": "U", "0,2": "D", "0,3": "A" } });
  });
  it("rejects a fully revealed word", () => {
    const all = new Set(["0,0", "0,1", "0,2", "0,3"]);
    const r = resolveHint(entries, sol, all, { type: "word", number: 1, direction: "across" });
    expect(r).toEqual({ ok: false, reason: "ALREADY_REVEALED" });
  });
});
