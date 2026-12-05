import { RATE_LIMIT } from "@/config/game";
import { rateLimit } from "@/lib/api/rate-limit";
import { readId, readJson, run, type RouteContext } from "@/lib/api/route-helpers";
import { hintBody } from "@/lib/api/schemas";
import { getActor, getDeps } from "@/lib/session/deps";
import { useHint } from "@/lib/session/service";

export async function POST(req: Request, ctx: RouteContext) {
  return run(async () => {
    const id = await readId(ctx);
    const body = hintBody.parse(await readJson(req));
    const actor = await getActor();
    rateLimit("hint", actor.clientId, RATE_LIMIT.hint);
    return useHint(getDeps(), id, actor, body);
  });
}
