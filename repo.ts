import type { RankInfo, ScoreRow, SessionPatch, SessionRow } from "./types";

export interface PuzzleRepo {
  getSession(id: string): Promise<SessionRow | null>;
  /**
   * Compare-and-swap on updated_at: applies the patch only if the row still has
   * expectedUpdatedAt. Returns the updated row, or null if someone else wrote first.
   */
  saveIfUnchanged(id: string, expectedUpdatedAt: string, patch: SessionPatch): Promise<SessionRow | null>;

  /** Insert a score. Returns "duplicate" when (user_id, daily_date) already exists. */
  insertScore(score: ScoreRow): Promise<"inserted" | "duplicate">;
  hasDailyScore(userId: string, dailyDate: string): Promise<boolean>;
  countScoredMini(userId: string, from: Date, to: Date): Promise<number>;
  getScoreForSession(sessionId: string): Promise<ScoreRow | null>;
  getRank(userId: string, period: RankInfo["period"], dailyDate: string | null, now: Date): Promise<number | null>;
}
