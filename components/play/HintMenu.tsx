"use client";

import { useEffect, useRef, useState } from "react";

interface Props {
  used: number;
  max: number;
  busy: boolean;
  canRevealLetter: boolean; // a letter cell is selected
  canRevealWord: boolean; // a word is selected
  onRevealLetter: () => void;
  onRevealWord: () => void;
}

/** "Bantuan 1/3" menu with Buka Huruf and Buka Kata (PRD 7.3). */
export function HintMenu({ used, max, busy, canRevealLetter, canRevealWord, onRevealLetter, onRevealWord }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const limitReached = used >= max;

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item =
    "flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-[var(--text)] hover:bg-[var(--cell-word)] disabled:cursor-not-allowed disabled:text-[var(--muted)] disabled:hover:bg-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--primary)]";

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="rounded-xl border border-[var(--cell-border)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--text)] hover:bg-[var(--cell-word)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
      >
        Bantuan {used}/{max}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute bottom-full left-0 z-20 mb-2 w-60 rounded-xl border border-[var(--cell-border)] bg-[var(--surface)] p-1 shadow-lg"
        >
          <button
            role="menuitem"
            type="button"
            disabled={busy || limitReached || !canRevealLetter}
            onClick={() => {
              setOpen(false);
              onRevealLetter();
            }}
            className={item}
          >
            Buka Huruf <span className="text-xs text-[var(--muted)]">1 bantuan</span>
          </button>
          <button
            role="menuitem"
            type="button"
            disabled={busy || limitReached || !canRevealWord}
            onClick={() => {
              setOpen(false);
              onRevealWord();
            }}
            className={item}
          >
            Buka Kata <span className="text-xs text-[var(--muted)]">1 bantuan</span>
          </button>
          <p className="px-3 pb-2 pt-1 text-xs text-[var(--muted)]" aria-live="polite">
            {limitReached
              ? `Batas bantuan ${max}x per puzzle sudah terpakai.`
              : `Sisa ${max - used} bantuan. Cek, Buka Huruf, dan Buka Kata berbagi batas yang sama. Tiap bantuan mengurangi skor.`}
          </p>
        </div>
      )}
    </div>
  );
}
