import { describe, expect, it } from "vitest";
import { computeScore, resolveElapsed } from "@/lib/scoring/score";

const none = { checks: 0, letters: 0, words: 0 };

describe("computeScore", () => {
  it("subtracts time and hint penalties", () => {
    // sedang base 1500: 272s time, 1 check (20) + 0 letters + 0 words
    expect(computeScore("sedang", 272, { ...none, checks: 1 })).toBe(1500 - 272 - 20);
  });
  it("applies each hint weight", () => {
    expect(computeScore("mudah", 0, { checks: 1, letters: 1, words: 1 })).toBe(1000 - 20 - 30 - 100);
  });
  it("caps time penalty at 60% of base", () => {
    expect(computeScore("mudah", 99999, none)).toBe(400);
  });
  it("never goes below 100", () => {
    expect(computeScore("mini7", 99999, { checks: 0, letters: 0, words: 3 })).toBe(100);
  });
});

describe("resolveElapsed", () => {
  const startedAt = new Date("2026-12-07T01:00:00Z");
  const finishedAt = new Date("2026-12-07T01:10:00Z"); // wall 600s
  const base = { level: "mudah" as const, startedAt, finishedAt, pausedSeconds: 0 };

  it("trusts a reported value inside the allowed window", () => {
    expect(resolveElapsed({ ...base, reportedSeconds: 500, pausedSeconds: 200 })).toBe(500);
  });
  it("cannot report less than wall minus pause", () => {
    expect(resolveElapsed({ ...base, reportedSeconds: 100, pausedSeconds: 50 })).toBe(550);
  });
  it("cannot report more than wall clock", () => {
    expect(resolveElapsed({ ...base, reportedSeconds: 9999, pausedSeconds: 600 })).toBe(600);
  });
  it("enforces the minimum plausible time", () => {
    const fast = { ...base, finishedAt: new Date("2026-12-07T01:00:05Z"), reportedSeconds: 5 };
    expect(resolveElapsed(fast)).toBe(60);
  });
});
