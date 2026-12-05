import { MemoryRepo } from "@/lib/session/memory-repo";
import type { Level } from "@/config/game";
import type { CellMap, SessionRow } from "@/lib/session/types";

// Tiny 3-word puzzle:  KUDA (across r0,c0) / KAKI (down r0,c0) / ADA (down r0,c2)
// K U D A
// A . A .
// K . A .
// I . . .
export const ENTRIES = [
  { number: 1, direction: "across", row: 0, col: 0, word: "KUDA" },
  { number: 1, direction: "down", row: 0, col: 0, word: "KAKI" },
  { number: 2, direction: "down", row: 0, col: 2, word: "DAA" },
];

export const CORRECT: CellMap = {
  "0,0": "K", "0,1": "U", "0,2": "D", "0,3": "A",
  "1,0": "A", "2,0": "K", "3,0": "I",
  "1,2": "A", "2,2": "A",
};

export const T0 = new Date("2026-12-07T01:00:00.000Z"); // 08:00 WIB Monday

export function makeRepo() {
  return new MemoryRepo();
}

export function addSession(
  repo: MemoryRepo,
  over: Partial<SessionRow> & { id: string } = { id: "s1" },
): SessionRow {
  return repo.addSession({
    userId: null,
    level: "mini7" as Level,
    isDaily: false,
    dailyDate: null,
    solution: { entries: ENTRIES },
    progress: {},
    hintsUsed: { checks: 0, letters: 0, words: 0 },
    elapsedSeconds: 0,
    status: "active",
    startedAt: new Date(T0.getTime() - 120_000).toISOString(),
    finishedAt: null,
    ...over,
  });
}
