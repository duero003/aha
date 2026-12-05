"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LEVEL_LABEL } from "@/config/game";
import { puzzleApi, PuzzleApiError } from "@/lib/client/puzzle-api";
import type { NotCountedReason, ResultView } from "@/lib/session/service";

export function formatTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

const REASON_TEXT: Record<NotCountedReason, string> = {
  guest: "Masuk dengan Google untuk menyimpan skor dan tampil di leaderboard.",
  daily_repeat: "Tantangan harian hanya dihitung untuk percobaan pertama.",
  mini_cap: "tidak masuk leaderboard",
};

const RANK_LABEL = { daily: "Peringkat hari ini", weekly: "Peringkat minggu ini" } as const;

export function ResultScreen({ sessionId }: { sessionId: string }) {
  const [view, setView] = useState<ResultView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    puzzleApi
      .result(sessionId)
      .then((r) => alive && setView(r))
      .catch((e: unknown) => alive && setError(e instanceof PuzzleApiError ? e.message : "Gagal memuat hasil."));
    return () => {
      alive = false;
    };
  }, [sessionId]);

  const card = "mx-auto w-full max-w-md rounded-2xl border border-[var(--cell-border)] bg-[var(--surface)] p-6 shadow-sm";
  const primaryBtn =
    "rounded-xl bg-[var(--primary)] px-4 py-2.5 text-center text-sm font-medium text-white hover:bg-[var(--primary-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]";
  const ghostBtn =
    "rounded-xl border border-[var(--cell-border)] px-4 py-2.5 text-center text-sm font-medium text-[var(--text)] hover:bg-[var(--cell-word)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--primary)]";

  if (error) {
    return (
      <div className={card} role="alert">
        <p className="text-sm text-[var(--wrong)]">{error}</p>
        <Link href="/" className={`${ghostBtn} mt-4 block`}>
          Ke Beranda
        </Link>
      </div>
    );
  }
  if (!view) return <div className={card}><p className="text-sm text-[var(--muted)]">Memuat hasil...</p></div>;

  if (view.status === "active") {
    return (
      <div className={card}>
        <p className="text-sm">Puzzle ini belum selesai.</p>
        <Link href={`/main/${sessionId}`} className={`${primaryBtn} mt-4 block`}>
          Lanjutkan puzzle
        </Link>
      </div>
    );
  }

  if (view.status === "gave_up") {
    return (
      <div className={card}>
        <h1 className="text-lg font-semibold text-[var(--text)]">Kamu menyerah</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">Skor tidak dicatat untuk puzzle ini.</p>
        <div className="mt-5 grid gap-2">
          <Link href={view.isDaily ? "/" : `/?level=${view.level}`} className={primaryBtn}>
            {view.isDaily ? "Ke Beranda" : "Puzzle Baru"}
          </Link>
          <Link href="/" className={ghostBtn}>Ganti Level</Link>
        </div>
      </div>
    );
  }

  const { hints } = view;
  return (
    <div className={card}>
      <p className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">
        {view.isDaily ? "Tantangan Harian" : LEVEL_LABEL[view.level]}
      </p>
      <h1 className="mt-1 text-lg font-semibold text-[var(--text)]">Puzzle selesai!</h1>

      <p className="mt-4 text-4xl font-bold text-[var(--primary)]" aria-label={`Skor ${view.score}`}>
        {view.score}
        {view.notCountedReason === "mini_cap" && (
          <span className="ml-2 align-middle text-xs font-normal text-[var(--muted)]">
            {REASON_TEXT.mini_cap}
          </span>
        )}
      </p>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-[var(--muted)]">Waktu</dt>
          <dd className="font-medium text-[var(--text)]">{formatTime(view.elapsedSeconds)}</dd>
        </div>
        <div>
          <dt className="text-[var(--muted)]">Bantuan</dt>
          <dd className="font-medium text-[var(--text)]">{hints.total}/{hints.max}</dd>
        </div>
        <div>
          <dt className="text-[var(--muted)]">Level</dt>
          <dd className="font-medium text-[var(--text)]">{LEVEL_LABEL[view.level]}</dd>
        </div>
        {view.rank && (
          <div>
            <dt className="text-[var(--muted)]">{RANK_LABEL[view.rank.period]}</dt>
            <dd className="font-medium text-[var(--text)]">#{view.rank.position}</dd>
          </div>
        )}
      </dl>

      {view.notCountedReason && view.notCountedReason !== "mini_cap" && (
        <p className="mt-4 rounded-lg bg-[var(--cell-word)] px-3 py-2 text-xs text-[var(--text)]">
          {REASON_TEXT[view.notCountedReason]}{" "}
          {view.notCountedReason === "guest" && (
            <Link href="/masuk" className="font-medium text-[var(--primary)] underline">Masuk</Link>
          )}
        </p>
      )}

      {view.isDaily && (
        <p className="mt-4 text-sm text-[var(--muted)]">Kembali besok untuk tantangan baru.</p>
      )}

      <div className="mt-5 grid gap-2">
        {!view.isDaily && (
          <Link href={`/?level=${view.level}`} className={primaryBtn}>Puzzle Baru</Link>
        )}
        <Link href="/" className={view.isDaily ? primaryBtn : ghostBtn}>Ganti Level</Link>
        <Link href="/leaderboard" className={ghostBtn}>Lihat Leaderboard</Link>
        {/* "Bagikan" is added in session 17 (PRD 18.3) */}
      </div>
    </div>
  );
}
