import { readId, run, type RouteContext } from "@/lib/api/route-helpers";
import { getActor, getDeps } from "@/lib/session/deps";
import { getResult } from "@/lib/session/service";

export async function GET(_req: Request, ctx: RouteContext) {
  return run(async () => {
    const id = await readId(ctx);
    return getResult(getDeps(), id, await getActor());
  });
}
