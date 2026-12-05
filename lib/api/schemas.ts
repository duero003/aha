import { z } from "zod";

const cellValue = z.union([
  z.string().regex(/^[A-Za-z]$/),
  z.object({ letter: z.string().regex(/^[A-Za-z]$/), pencil: z.boolean() }),
]);

export const cellsSchema = z.record(z.string().regex(/^\d{1,3},\d{1,3}$/), cellValue).refine(
  (r) => Object.keys(r).length <= 19 * 19,
  "too many cells",
);

export const sessionIdSchema = z.string().uuid();

export const checkBody = z.object({ cells: cellsSchema });

export const hintBody = z.discriminatedUnion("type", [
  z.object({ type: z.literal("letter"), row: z.number().int().min(0).max(30), col: z.number().int().min(0).max(30) }),
  z.object({
    type: z.literal("word"),
    number: z.number().int().min(1).max(200),
    direction: z.enum(["across", "down"]),
  }),
]);

export const finishBody = z.object({
  grid: cellsSchema,
  elapsedSeconds: z.number().int().min(0).max(24 * 3600).optional(),
});
