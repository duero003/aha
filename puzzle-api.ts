import type { CellMap, CellKey, Direction } from "@/lib/session/types";
import type { CheckResult, FinishResult, GiveUpResult, HintResult, ResultView } from "@/lib/session/service";

export class PuzzleApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}

interface ErrorBody {
  error?: { code?: string; message?: string; [k: string]: unknown };
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
  } catch {
    throw new PuzzleApiError(0, "NETWORK", "Tidak ada koneksi. Coba lagi.");
  }
  const body: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = (body as ErrorBody).error ?? {};
    const { code, message, ...extra } = e;
    throw new PuzzleApiError(res.status, code ?? "ERROR", message ?? "Terjadi kesalahan. Coba lagi.", extra);
  }
  return body as T;
}

const post = <T>(path: string, data?: unknown) =>
  call<T>(path, { method: "POST", body: data === undefined ? undefined : JSON.stringify(data) });

export const puzzleApi = {
  check: (id: string, cells: CellMap) => post<CheckResult>(`/api/puzzle/${id}/check`, { cells }),
  revealLetter: (id: string, row: number, col: number) =>
    post<HintResult>(`/api/puzzle/${id}/hint`, { type: "letter", row, col }),
  revealWord: (id: string, number: number, direction: Direction) =>
    post<HintResult>(`/api/puzzle/${id}/hint`, { type: "word", number, direction }),
  finish: (id: string, grid: CellMap, elapsedSeconds?: number) =>
    post<FinishResult>(`/api/puzzle/${id}/finish`, { grid, elapsedSeconds }),
  giveUp: (id: string) => post<GiveUpResult>(`/api/puzzle/${id}/giveup`),
  result: (id: string) => call<ResultView>(`/api/puzzle/${id}/result`),
};

export type { CellKey };
