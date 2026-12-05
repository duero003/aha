import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import {
  checkPuzzle,
  finishPuzzle,
  getResult,
  giveUpPuzzle,
  useHint,
  type Deps,
} from "@/lib/session/service";
import type { MemoryRepo } from "@/lib/session/memory-repo";
import { readProgress } from "@/lib/session/cells";
import { addSession, CORRECT, makeRepo, T0 } from "./helpers";

let repo: MemoryRepo;
let deps: Deps;
const guest = { userId: null };
const alice = { userId: "alice" };

beforeEach(() => {
  repo = makeRepo();
  deps = { repo, now: () => T0 };
});

async function expectError(p: Promise<unknown>, status: number, code: string) {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(ApiError);
  expect((err as ApiError).status).toBe(status);
  expect((err as ApiError).code).toBe(code);
}

describe("check", () => {
  it("returns wrong cells, skips pencil, consumes one hint", async () => {
    addSession(repo, { id: "s1" });
    const r = await checkPuzzle(deps, "s1", guest, {
      "0,0": "K",
      "0,1": "X",
      "0,2": { letter: "Z", pencil: true },
    });
    expect(r.wrongCells).toEqual(["0,1"]);
    expect(r.skippedPencil).toBe(1);
    expect(r.hints.total).toBe(1);
    expect(repo.sessions.get("s1")?.hintsUsed.checks).toBe(1);
  });
  it("does not consume a hint when there is nothing to check", async () => {
    addSession(repo, { id: "s1" });
    await expectError(checkPuzzle(deps, "s1", guest, { "0,0": { letter: "K", pencil: true } }), 400, "NOTHING_TO_CHECK");
    expect(repo.sessions.get("s1")?.hintsUsed.checks).toBe(0);
  });
  it("never returns solution letters", async () => {
    addSession(repo, { id: "s1" });
    const r = await checkPuzzle(deps, "s1", guest, { "0,0": "Q" });
    expect(JSON.stringify(r)).not.toMatch(/"K"/);
  });
});

describe("hints", () => {
  it("rejects the 4th hint (shared limit across types)", async () => {
    addSession(repo, { id: "s1" });
    await useHint(deps, "s1", guest, { type: "letter", row: 0, col: 0 });
    await useHint(deps, "s1", guest, { type: "word", number: 2, direction: "down" });
    await checkPuzzle(deps, "s1", guest, { "0,1": "U" });
    await expectError(useHint(deps, "s1", guest, { type: "letter", row: 0, col: 1 }), 409, "HINT_LIMIT");
    await expectError(checkPuzzle(deps, "s1", guest, { "0,1": "U" }), 409, "HINT_LIMIT");
    const h = repo.sessions.get("s1")?.hintsUsed;
    expect(h).toEqual({ checks: 1, letters: 1, words: 1 });
  });
  it("reveals as locked ink, overwriting pencil, and only returns the hinted cells", async () => {
    addSession(repo, { id: "s1", progress: { cells: { "0,1": { letter: "Z", pencil: true } } } });
    const r = await useHint(deps, "s1", guest, { type: "letter", row: 0, col: 1 });
    expect(r.revealed).toEqual({ "0,1": "U" });
    const p = readProgress(repo.sessions.get("s1")?.progress);
    expect(p.cells["0,1"]).toEqual({ letter: "U", pencil: false });
    expect(p.revealed).toEqual(["0,1"]);
  });
  it("does not charge for an already revealed letter", async () => {
    addSession(repo, { id: "s1" });
    await useHint(deps, "s1", guest, { type: "letter", row: 0, col: 1 });
    await expectError(useHint(deps, "s1", guest, { type: "letter", row: 0, col: 1 }), 400, "ALREADY_REVEALED");
    expect(repo.sessions.get("s1")?.hintsUsed.letters).toBe(1);
  });
  it("retries when an autosave bumps the version, without losing the hint", async () => {
    addSession(repo, { id: "s1" });
    const original = repo.saveIfUnchanged.bind(repo);
    let first = true;
    repo.saveIfUnchanged = async (id, v, patch) => {
      if (first) {
        first = false;
        repo.touch(id);
      }
      return original(id, v, patch);
    };
    const r = await useHint(deps, "s1", guest, { type: "letter", row: 0, col: 0 });
    expect(r.hints.total).toBe(1);
  });
});

describe("access", () => {
  it("blocks another user from an owned session", async () => {
    addSession(repo, { id: "s1", userId: "alice" });
    await expectError(checkPuzzle(deps, "s1", { userId: "bob" }, { "0,0": "K" }), 403, "FORBIDDEN");
    await expectError(checkPuzzle(deps, "s1", guest, { "0,0": "K" }), 403, "FORBIDDEN");
  });
  it("404 for unknown session, 409 for finished session", async () => {
    await expectError(checkPuzzle(deps, "nope", guest, {}), 404, "NOT_FOUND");
    addSession(repo, { id: "s1", status: "completed" });
    await expectError(useHint(deps, "s1", guest, { type: "letter", row: 0, col: 0 }), 409, "NOT_ACTIVE");
  });
});

describe("finish", () => {
  it("incorrect grid returns wrong cells and consumes no hint", async () => {
    addSession(repo, { id: "s1", userId: "alice" });
    const r = await finishPuzzle(deps, "s1", alice, { cells: { ...CORRECT, "0,1": "X" } });
    expect(r).toEqual({ correct: false, wrongCells: ["0,1"], emptyCount: 0 });
    expect(repo.sessions.get("s1")?.status).toBe("active");
    expect(repo.sessions.get("s1")?.hintsUsed).toEqual({ checks: 0, letters: 0, words: 0 });
    expect(repo.scores).toHaveLength(0);
  });
  it("correct grid completes, scores, treats pencil as ink", async () => {
    addSession(repo, {
      id: "s1",
      userId: "alice",
      hintsUsed: { checks: 1, letters: 0, words: 0 },
      elapsedSeconds: 100,
    });
    const cells = { ...CORRECT, "0,1": { letter: "U", pencil: true } };
    const r = await finishPuzzle(deps, "s1", alice, { cells, elapsedSeconds: 100 });
    if (!r.correct) throw new Error("expected correct");
    // wall = 120s, no pause reported -> elapsed 120; mini7 base 400 - 120 - 20
    expect(r.elapsedSeconds).toBe(120);
    expect(r.score).toBe(400 - 120 - 20);
    expect(r.countsForLeaderboard).toBe(true);
    expect(r.rank).toEqual({ period: "weekly", position: 1 });
    expect(repo.scores).toHaveLength(1);
    expect(readProgress(repo.sessions.get("s1")?.progress).cells["0,1"]).toEqual({ letter: "U", pencil: false });
  });
  it("is idempotent: finishing twice never double-scores", async () => {
    addSession(repo, { id: "s1", userId: "alice" });
    const a = await finishPuzzle(deps, "s1", alice, { cells: CORRECT });
    const b = await finishPuzzle(deps, "s1", alice, { cells: CORRECT });
    expect(b).toEqual(a);
    expect(repo.scores).toHaveLength(1);
  });
  it("guest sees a score but nothing is stored", async () => {
    addSession(repo, { id: "s1" });
    const r = await finishPuzzle(deps, "s1", guest, { cells: CORRECT });
    if (!r.correct) throw new Error("expected correct");
    expect(r.score).toBeGreaterThan(0);
    expect(r.notCountedReason).toBe("guest");
    expect(r.rank).toBeNull();
    expect(repo.scores).toHaveLength(0);
  });
});

describe("daily challenge", () => {
  it("scores only the first completed attempt per user per day", async () => {
    const daily = { isDaily: true, dailyDate: "2026-12-07", level: "sedang" as const, userId: "alice" };
    addSession(repo, { id: "d1", ...daily });
    addSession(repo, { id: "d2", ...daily });
    const first = await finishPuzzle(deps, "d1", alice, { cells: CORRECT });
    const second = await finishPuzzle(deps, "d2", alice, { cells: CORRECT });
    if (!first.correct || !second.correct) throw new Error("expected correct");
    expect(first.countsForLeaderboard).toBe(true);
    expect(first.rank).toEqual({ period: "daily", position: 1 });
    expect(second.countsForLeaderboard).toBe(false);
    expect(second.notCountedReason).toBe("daily_repeat");
    expect(repo.scores.filter((s) => s.isDaily)).toHaveLength(1);
  });
});

describe("mini leaderboard cap", () => {
  it("6th mini of the WIB day shows a score but does not count", async () => {
    for (let i = 1; i <= 6; i++) addSession(repo, { id: `m${i}`, userId: "alice" });
    const results = [];
    for (let i = 1; i <= 6; i++) results.push(await finishPuzzle(deps, `m${i}`, alice, { cells: CORRECT }));
    const flags = results.map((r) => (r.correct ? r.countsForLeaderboard : null));
    expect(flags).toEqual([true, true, true, true, true, false]);
    const sixth = results[5];
    if (!sixth.correct) throw new Error("expected correct");
    expect(sixth.score).toBeGreaterThan(0);
    expect(sixth.notCountedReason).toBe("mini_cap");
    expect(sixth.rank).toBeNull();
    expect(repo.scores).toHaveLength(6); // still recorded for stats/streak
    const counted = repo.scores.filter((s) => s.countsForLeaderboard).reduce((n, s) => n + s.score, 0);
    expect(await repo.getRank("alice", "weekly", null, T0)).toBe(1);
    expect(counted).toBe(repo.scores.slice(0, 5).reduce((n, s) => n + s.score, 0));
  });
  it("does not apply to normal levels", async () => {
    for (let i = 1; i <= 6; i++) addSession(repo, { id: `n${i}`, userId: "alice", level: "mudah" });
    for (let i = 1; i <= 6; i++) await finishPuzzle(deps, `n${i}`, alice, { cells: CORRECT });
    expect(repo.scores.every((s) => s.countsForLeaderboard)).toBe(true);
  });
});

describe("give up", () => {
  it("reveals the solution, records no score", async () => {
    addSession(repo, { id: "s1", userId: "alice" });
    const r = await giveUpPuzzle(deps, "s1", alice);
    expect(r.solution["0,0"]).toBe("K");
    expect(repo.sessions.get("s1")?.status).toBe("gave_up");
    expect(repo.scores).toHaveLength(0);
    expect(await getResult(deps, "s1", alice)).toMatchObject({ status: "gave_up" });
    await expectError(finishPuzzle(deps, "s1", alice, { cells: CORRECT }), 409, "NOT_ACTIVE");
  });
});

describe("result view", () => {
  it("returns the same result as finish", async () => {
    addSession(repo, { id: "s1", userId: "alice" });
    const fin = await finishPuzzle(deps, "s1", alice, { cells: CORRECT });
    const res = await getResult(deps, "s1", alice);
    if (!fin.correct) throw new Error("expected correct");
    const { correct: _c, ...finView } = fin;
    expect(res).toEqual(finView);
  });
  it("reports active sessions", async () => {
    addSession(repo, { id: "s1" });
    expect(await getResult(deps, "s1", guest)).toEqual({ status: "active" });
  });
});
