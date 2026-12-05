import type { SupabaseClient } from "@supabase/supabase-js";
import type { PuzzleRepo } from "./repo";
import type { HintCounts, RankInfo, ScoreRow, SessionPatch, SessionRow, SessionStatus } from "./types";
import { LEVELS } from "@/config/game";
import type { Level } from "@/config/game";
import { wibWeekBounds } from "@/lib/time/wib";

interface SessionDbRow {
  id: string;
  user_id: string | null;
  level: string;
  is_daily: boolean;
  daily_date: string | null;
  solution: unknown;
  progress: unknown;
  hints_used: Partial<HintCounts> | null;
  elapsed_seconds: number;
  status: string;
  started_at: string;
  finished_at: string | null;
  updated_at: string;
}

interface ScoreDbRow {
  user_id: string;
  session_id: string;
  level: string;
  score: number;
  elapsed_seconds: number;
  hints_total: number;
  is_daily: boolean;
  daily_date: string | null;
  counts_for_leaderboard: boolean;
  completed_at: string;
}

const SESSION_COLUMNS =
  "id,user_id,level,is_daily,daily_date,solution,progress,hints_used,elapsed_seconds,status,started_at,finished_at,updated_at";

function toLevel(v: string): Level {
  const found = LEVELS.find((l) => l === v);
  if (!found) throw new Error(`Unknown level in database: ${v}`);
  return found;
}

function toStatus(v: string): SessionStatus {
  if (v === "active" || v === "completed" || v === "gave_up") return v;
  throw new Error(`Unknown status in database: ${v}`);
}

function toSession(r: SessionDbRow): SessionRow {
  return {
    id: r.id,
    userId: r.user_id,
    level: toLevel(r.level),
    isDaily: r.is_daily,
    dailyDate: r.daily_date,
    solution: r.solution,
    progress: r.progress,
    hintsUsed: {
      checks: r.hints_used?.checks ?? 0,
      letters: r.hints_used?.letters ?? 0,
      words: r.hints_used?.words ?? 0,
    },
    elapsedSeconds: r.elapsed_seconds,
    status: toStatus(r.status),
    startedAt: r.started_at,
    finishedAt: r.finished_at,
    updatedAt: r.updated_at,
  };
}

function toScore(r: ScoreDbRow): ScoreRow {
  return {
    userId: r.user_id,
    sessionId: r.session_id,
    level: toLevel(r.level),
    score: r.score,
    elapsedSeconds: r.elapsed_seconds,
    hintsTotal: r.hints_total,
    isDaily: r.is_daily,
    dailyDate: r.daily_date,
    countsForLeaderboard: r.counts_for_leaderboard,
    completedAt: r.completed_at,
  };
}

export class SupabaseRepo implements PuzzleRepo {
  constructor(private db: SupabaseClient) {}

  async getSession(id: string): Promise<SessionRow | null> {
    const { data, error } = await this.db
      .from("puzzle_sessions")
      .select(SESSION_COLUMNS)
      .eq("id", id)
      .maybeSingle<SessionDbRow>();
    if (error) throw error;
    return data ? toSession(data) : null;
  }

  async saveIfUnchanged(id: string, expectedUpdatedAt: string, patch: SessionPatch): Promise<SessionRow | null> {
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.progress !== undefined) update.progress = patch.progress;
    if (patch.hintsUsed !== undefined) update.hints_used = patch.hintsUsed;
    if (patch.elapsedSeconds !== undefined) update.elapsed_seconds = patch.elapsedSeconds;
    if (patch.status !== undefined) update.status = patch.status;
    if (patch.finishedAt !== undefined) update.finished_at = patch.finishedAt;

    const { data, error } = await this.db
      .from("puzzle_sessions")
      .update(update)
      .eq("id", id)
      .eq("updated_at", expectedUpdatedAt)
      .eq("status", "active")
      .select(SESSION_COLUMNS)
      .returns<SessionDbRow[]>();
    if (error) throw error;
    const row = data?.[0];
    return row ? toSession(row) : null;
  }

  async insertScore(s: ScoreRow): Promise<"inserted" | "duplicate"> {
    const { error } = await this.db.from("scores").insert({
      user_id: s.userId,
      session_id: s.sessionId,
      level: s.level,
      score: s.score,
      elapsed_seconds: s.elapsedSeconds,
      hints_total: s.hintsTotal,
      is_daily: s.isDaily,
      daily_date: s.dailyDate,
      counts_for_leaderboard: s.countsForLeaderboard,
      completed_at: s.completedAt,
    });
    if (error) {
      if (error.code === "23505") return "duplicate"; // unique (user_id, daily_date)
      throw error;
    }
    return "inserted";
  }

  async hasDailyScore(userId: string, dailyDate: string): Promise<boolean> {
    const { count, error } = await this.db
      .from("scores")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("daily_date", dailyDate);
    if (error) throw error;
    return (count ?? 0) > 0;
  }

  async countScoredMini(userId: string, from: Date, to: Date): Promise<number> {
    const { count, error } = await this.db
      .from("scores")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .in("level", ["mini7", "mini9"])
      .eq("counts_for_leaderboard", true)
      .gte("completed_at", from.toISOString())
      .lt("completed_at", to.toISOString());
    if (error) throw error;
    return count ?? 0;
  }

  async getScoreForSession(sessionId: string): Promise<ScoreRow | null> {
    const { data, error } = await this.db
      .from("scores")
      .select("*")
      .eq("session_id", sessionId)
      .maybeSingle<ScoreDbRow>();
    if (error) throw error;
    return data ? toScore(data) : null;
  }

  // NOTE: aggregates in JS. Fine for ~20 users; replace with an RPC/view when session 12 adds leaderboard SQL.
  async getRank(userId: string, period: RankInfo["period"], dailyDate: string | null, now: Date): Promise<number | null> {
    const totals = new Map<string, number>();
    if (period === "daily") {
      if (!dailyDate) return null;
      const { data, error } = await this.db
        .from("scores")
        .select("user_id,score")
        .eq("is_daily", true)
        .eq("daily_date", dailyDate)
        .limit(5000)
        .returns<{ user_id: string; score: number }[]>();
      if (error) throw error;
      for (const r of data ?? []) totals.set(r.user_id, Math.max(totals.get(r.user_id) ?? 0, r.score));
    } else {
      const { start, end } = wibWeekBounds(now);
      const { data, error } = await this.db
        .from("scores")
        .select("user_id,score")
        .eq("counts_for_leaderboard", true)
        .gte("completed_at", start.toISOString())
        .lt("completed_at", end.toISOString())
        .limit(5000)
        .returns<{ user_id: string; score: number }[]>();
      if (error) throw error;
      for (const r of data ?? []) totals.set(r.user_id, (totals.get(r.user_id) ?? 0) + r.score);
    }
    const mine = totals.get(userId);
    if (mine === undefined) return null;
    let better = 0;
    for (const v of totals.values()) if (v > mine) better++;
    return better + 1;
  }
}
