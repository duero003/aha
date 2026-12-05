"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { usePuzzleActions } from "@/hooks/usePuzzleActions";
import type { CellKey, CellMap, Direction } from "@/lib/session/types";
import { HintMenu } from "./HintMenu";

export interface Selection {
  row: number;
  col: number;
  /** the word (number + direction) currently highlighted */
  word: { number: number; direction: Direction } | null;
}

interface Props {
  sessionId: string;
  initialHints: { checks: number; letters: number; words: number };
  maxHints: number;
  /** current grid from play-screen state (ink + pencil), sent as-is to check/finish */
  getCells: () => CellMap;
  getSelection: () => Selection | null;
  getElapsedSeconds?: () => number;
  /** server told us which cells are wrong -> flash them red */
  onWrongCells: (keys: CellKey[]) => void;
  /** server revealed cells (locked ink) -> write them into play state */
  onReveal: (cells: Record<CellKey, string>) => void;
  /** Menyerah confirmed -> show all answers */
  onGaveUp: (solution: Record<CellKey, string>) => void;
}

/** Cek, Bantuan, Selesai and Menyerah. Hapus Semua / Undo / Pensil live elsewhere. */
export function PuzzleActionBar(props: Props) {
  const router = useRouter();
  const { hints, busy, message, check, revealLetter, revealWord, finish, giveUp } = usePuzzleActions({
    sessionId: props.sessionId,
    initialHints: props.initialHints,
    maxHints: props.maxHints,
  });
  const [confirmGiveUp, setConfirmGiveUp] = useState(false);
  const [finishNote, setFinishNote] = useState<string | null>(null);

  const btn =
    "rounded-xl border border-[var(--cell-border)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--text)] hover:bg-[var(--cell-word)] disabled:cursor-not-allowed disabled:text-[var(--muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--primary)]";

  const onCheck = async () => {
    const r = await check(props.getCells());
    if (r) props.onWrongCells(r.wrongCells);
  };

  const onRevealLetter = async () => {
    const sel = props.getSelection();
    if (!sel) return;
    const revealed = await revealLetter(sel.row, sel.col);
    if (revealed) props.onReveal(revealed);
  };

  const onRevealWord = async () => {
    const sel = props.getSelection();
    if (!sel?.word) return;
    const revealed = await revealWord(sel.word.number, sel.word.direction);
    if (revealed) props.onReveal(revealed);
  };

  const onFinish = async () => {
    setFinishNote(null);
    const r = await finish(props.getCells(), props.getElapsedSeconds?.());
    if (!r) return;
    if (r.correct) {
      router.push(`/selesai/${props.sessionId}`);
      return;
    }
    props.onWrongCells(r.wrongCells);
    setFinishNote(
      r.emptyCount > 0
        ? `Masih ada ${r.emptyCount} kotak kosong${r.wrongCells.length ? ` dan ${r.wrongCells.length} huruf salah` : ""}.`
        : `Ada ${r.wrongCells.length} huruf yang masih salah. Ini tidak memakai bantuan.`,
    );
  };

  const onGiveUp = async () => {
    setConfirmGiveUp(false);
    const solution = await giveUp();
    if (solution) {
      props.onGaveUp(solution);
      router.push(`/selesai/${props.sessionId}`);
    }
  };

  const sel = props.getSelection();
  const limitReached = hints.total >= hints.max;
  const note = finishNote ?? message;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btn} disabled={busy || limitReached} onClick={onCheck}>
          Cek
        </button>
        <HintMenu
          used={hints.total}
          max={hints.max}
          busy={busy}
          canRevealLetter={sel !== null}
          canRevealWord={sel?.word != null}
          onRevealLetter={onRevealLetter}
          onRevealWord={onRevealWord}
        />
        <button
          type="button"
          disabled={busy}
          onClick={onFinish}
          className="rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
        >
          Selesai
        </button>
        <button type="button" className={btn} disabled={busy} onClick={() => setConfirmGiveUp(true)}>
          Menyerah
        </button>
      </div>
      {limitReached && (
        <p className="text-xs text-[var(--muted)]">Batas bantuan {hints.max}x per puzzle sudah terpakai.</p>
      )}
      <p role="status" aria-live="polite" className="min-h-5 text-xs text-[var(--muted)]">
        {note}
      </p>
      <ConfirmDialog
        open={confirmGiveUp}
        title="Menyerah?"
        description="Semua jawaban akan dibuka dan skor tidak dicatat."
        confirmLabel="Ya, menyerah"
        onConfirm={onGiveUp}
        onCancel={() => setConfirmGiveUp(false)}
      />
    </div>
  );
}
