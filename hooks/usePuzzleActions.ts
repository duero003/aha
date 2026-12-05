"use client";

import { useCallback, useState } from "react";
import { puzzleApi, PuzzleApiError } from "@/lib/client/puzzle-api";
import type { CellKey, CellMap, Direction } from "@/lib/session/types";
import type { FinishResult, HintState } from "@/lib/session/service";

export interface UsePuzzleActionsOptions {
  sessionId: string;
  /** hints already used when the puzzle was loaded (from GET /api/puzzle/:id) */
  initialHints: { checks: number; letters: number; words: number };
  maxHints: number;
}

export function usePuzzleActions({ sessionId, initialHints, maxHints }: UsePuzzleActionsOptions) {
  const initialTotal = initialHints.checks + initialHints.letters + initialHints.words;
  const [hints, setHints] = useState<Pick<HintState, "total" | "max" | "left">>({
    total: initialTotal,
    max: maxHints,
    left: Math.max(0, maxHints - initialTotal),
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const guard = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    setBusy(true);
    setMessage(null);
    try {
      return await fn();
    } catch (e) {
      setMessage(e instanceof PuzzleApiError ? e.message : "Terjadi kesalahan. Coba lagi.");
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  const applyHints = (h: HintState) => setHints({ total: h.total, max: h.max, left: h.left });

  const check = useCallback(
    (cells: CellMap) =>
      guard(async () => {
        const r = await puzzleApi.check(sessionId, cells);
        applyHints(r.hints);
        if (r.skippedPencil > 0) setMessage(`${r.skippedPencil} kotak pensil dilewati`);
        else if (r.wrongCells.length === 0) setMessage("Semua huruf tinta yang terisi sudah benar.");
        return r;
      }),
    [guard, sessionId],
  );

  const revealLetter = useCallback(
    (row: number, col: number) =>
      guard(async () => {
        const r = await puzzleApi.revealLetter(sessionId, row, col);
        applyHints(r.hints);
        return r.revealed as Record<CellKey, string>;
      }),
    [guard, sessionId],
  );

  const revealWord = useCallback(
    (number: number, direction: Direction) =>
      guard(async () => {
        const r = await puzzleApi.revealWord(sessionId, number, direction);
        applyHints(r.hints);
        return r.revealed as Record<CellKey, string>;
      }),
    [guard, sessionId],
  );

  const finish = useCallback(
    (grid: CellMap, elapsedSeconds?: number): Promise<FinishResult | null> =>
      guard(() => puzzleApi.finish(sessionId, grid, elapsedSeconds)),
    [guard, sessionId],
  );

  const giveUp = useCallback(
    () => guard(async () => (await puzzleApi.giveUp(sessionId)).solution as Record<CellKey, string>),
    [guard, sessionId],
  );

  return { hints, busy, message, setMessage, check, revealLetter, revealWord, finish, giveUp };
}
