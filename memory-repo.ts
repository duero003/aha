import type { PuzzleRepo } from "./repo";
import type { RankInfo, ScoreRow, SessionPatch, SessionRow } from "./types";
import { wibWeekBounds } from "@/lib/time/wib";

/** In-memory PuzzleRepo used by unit tests. */
export class MemoryRepo implements PuzzleRepo {
  sessions = new Map<string, SessionRow>();
  scores: ScoreRow[] = [];
  private tick = 0;

  addSession(row: Omit<SessionRow, "updatedAt"> & { updatedAt?: string }): SessionRow {
    const full: SessionRow = { ...row, updatedAt: row.updatedAt ?? this.nextVersion() };
    this.sessions.set(full.id, full);
    return full;
  }

  private nextVersion(): string {
    this.tick++;
    return `v${this.tick}`;
  }

  async getSession(id: string): Promise<SessionRow | null> {
    const s = this.sessions.get(id);
    return s ? structuredClone(s) : null;
  }

  async saveIfUnchanged(id: string, expected: string, patch: SessionPatch): Promise<SessionRow | null> {
    const s = this.sessions.get(id);
    if (!s || s.updatedAt !== expected) return null;
    const next: SessionRow = {
      ...s,
      ...(patch.progress !== undefined ? { progress: patch.progress } : {}),
      ...(patch.hintsUsed !== undefined ? { hintsUsed: patch.hintsUsed } : {}),
      ...(patch.elapsedSeconds !== undefined ? { elapsedSeconds: patch.elapsedSeconds } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.finishedAt !== undefined ? { finishedAt: patch.finishedAt } : {}),
      updatedAt: this.nextVersion(),
    };
    this.sessions.set(id, next);
    return structuredClone(next);
  }

  /** Simulates a concurrent autosave bumping the version. */
  touch(id: string): void {
    const s = this.sessions.get(id);
    if (s) s.updatedAt = this.nextVersion();
  }

  async insertScore(score: ScoreRow): Promise<"inserted" | "duplicate"> {
    if (
      score.dailyDate &&
      this.scores.some((s) => s.userId === score.userId && s.dailyDate === score.dailyDate)
    ) {
      return "duplicate";
    }
    this.scores.push(structuredClone(score));
    return "inserted";
  }

  async hasDailyScore(userId: string, dailyDate: string): Promise<boolean> {
    return this.scores.some((s) => s.userId === userId && s.dailyDate === dailyDate);
  }

  async countScoredMini(userId: string, from: Date, to: Date): Promise<number> {
    return this.scores.filter((s) => {
      const t = Date.parse(s.completedAt);
      return (
        s.userId === userId &&
        (s.level === "mini7" || s.level === "mini9") &&
        s.countsForLeaderboard &&
        t >= from.getTime() &&
        t < to.getTime()
      );
    }).length;
  }

  async getScoreForSession(sessionId: string): Promise<ScoreRow | null> {
    const s = this.scores.find((x) => x.sessionId === sessionId);
    return s ? structuredClone(s) : null;
  }

  async getRank(userId: string, period: RankInfo["period"], dailyDate: string | null, now: Date): Promise<number | null> {
    const totals = new Map<string, number>();
    if (period === "daily") {
      for (const s of this.scores) {
        if (s.isDaily && s.dailyDate === dailyDate) totals.set(s.userId, Math.max(totals.get(s.userId) ?? 0, s.score));
      }
    } else {
      const { start, end } = wibWeekBounds(now);
      for (const s of this.scores) {
        const t = Date.parse(s.completedAt);
        if (s.countsForLeaderboard && t >= start.getTime() && t < end.getTime()) {
          totals.set(s.userId, (totals.get(s.userId) ?? 0) + s.score);
        }
      }
    }
    const mine = totals.get(userId);
    if (mine === undefined) return null;
    let better = 0;
    for (const v of totals.values()) if (v > mine) better++;
    return better + 1;
  }
}
