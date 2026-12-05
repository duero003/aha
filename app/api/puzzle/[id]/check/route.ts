import { RATE_LIMIT } from "@/config/game";
import { rateLimit } from "@/lib/api/rate-limit";
import { readId, readJson, run, type RouteContext } from "@/lib/api/route-helpers";
import { checkBody } from "@/lib/api/schemas";
import { getActor, getDeps } from "@/lib/session/deps";
import { checkPuzzle } from "@/lib/session/service";

export async function POST(req: Request, ctx: RouteContext) {
  return run(async () => {
    const id = await readId(ctx);
    const body = checkBody.parse(await readJson(req));
    const actor = await getActor();
    rateLimit("check", actor.clientId, RATE_LIMIT.check);
    return checkPuzzle(getDeps(), id, actor, body.cells);
  });
}
