import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export const errors = {
  notFound: () => new ApiError(404, "NOT_FOUND", "Puzzle tidak ditemukan."),
  forbidden: () => new ApiError(403, "FORBIDDEN", "Puzzle ini bukan milikmu."),
  notActive: () => new ApiError(409, "NOT_ACTIVE", "Puzzle ini sudah selesai."),
  hintLimit: (max: number) =>
    new ApiError(409, "HINT_LIMIT", `Batas bantuan ${max}x per puzzle sudah terpakai.`),
  rateLimited: () =>
    new ApiError(429, "RATE_LIMITED", "Terlalu banyak permintaan. Coba lagi sebentar lagi."),
  busy: () =>
    new ApiError(409, "BUSY", "Puzzle sedang diperbarui, coba lagi."),
};

export function toResponse(err: unknown): NextResponse {
  if (err instanceof ApiError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message, ...err.extra } },
      { status: err.status },
    );
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      { error: { code: "BAD_REQUEST", message: "Data yang dikirim tidak valid." } },
      { status: 400 },
    );
  }
  console.error("[api] unexpected error", err);
  return NextResponse.json(
    { error: { code: "INTERNAL", message: "Terjadi kesalahan. Coba lagi." } },
    { status: 500 },
  );
}
