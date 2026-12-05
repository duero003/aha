import { NextResponse } from "next/server";
import { sessionIdSchema } from "./schemas";
import { toResponse } from "./errors";

export type RouteContext = { params: Promise<{ id: string }> };

export async function readId(ctx: RouteContext): Promise<string> {
  const { id } = await ctx.params;
  return sessionIdSchema.parse(id);
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return {};
  }
}

export async function run(fn: () => Promise<unknown>): Promise<NextResponse> {
  try {
    return NextResponse.json(await fn());
  } catch (err) {
    return toResponse(err);
  }
}
