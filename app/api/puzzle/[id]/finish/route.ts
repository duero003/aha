import { RATE_LIMIT } from "@/config/game";
import { rateLimit } from "@/lib/api/rate-limit";
import { readId, readJson, run, type RouteContext } from "@/lib/api/route-helpers";
import { finishBody } from "@/lib/api/schemas";
import { getActor, getDeps } from "@/lib/session/deps";
import { finishPuzzle } from "@/lib/session/service";

export async function POST(req: Request, ctx: RouteContext) {
  return run(async () => {
    const id = await readId(ctx);
    const body = finishBody.parse(await readJson(req));
    const actor = await getActor();
    rateLimit("finish", actor.clientId, RATE_LIMIT.finish);
    return finishPuzzle(getDeps(), id, actor, { cells: body.grid, elapsedSeconds: body.elapsedSeconds });
  });
}
