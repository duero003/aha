import type { Level } from "@/config/game";

export type { Level };
export type Direction = "across" | "down";
export type CellKey = string; // "row,col" (0-based)

export interface ProgressCell {
  letter: string;
  pencil: boolean;
}
// string = legacy data, treated as ink (PRD 18.5)
export type RawCell = ProgressCell | string;
export type CellMap = Record<CellKey, RawCell>;

export interface HintCounts {
  checks: number;
  letters: number;
  words: number;
}

export interface SolutionEntry {
  number: number;
  direction: Direction;
  row: number;
  col: number;
  length: number;
  word: string;
}

export type SessionStatus = "active" | "completed" | "gave_up";

export interface SessionRow {
  id: string;
  userId: string | null;
  level: Level;
  isDaily: boolean;
  dailyDate: string | null;
  solution: unknown;
  progress: unknown;
  hintsUsed: HintCounts;
  elapsedSeconds: number;
  status: SessionStatus;
  startedAt: string;
  finishedAt: string | null;
  updatedAt: string;
}

export interface SessionPatch {
  progress?: unknown;
  hintsUsed?: HintCounts;
  elapsedSeconds?: number;
  status?: SessionStatus;
  finishedAt?: string | null;
}

export interface ScoreRow {
  userId: string;
  sessionId: string;
  level: Level;
  score: number;
  elapsedSeconds: number;
  hintsTotal: number;
  isDaily: boolean;
  dailyDate: string | null;
  countsForLeaderboard: boolean;
  completedAt: string;
}

export type RankPeriod = "daily" | "weekly";
export interface RankInfo {
  period: RankPeriod;
  position: number;
}
