import { readId, run, type RouteContext } from "@/lib/api/route-helpers";
import { getActor, getDeps } from "@/lib/session/deps";
import { giveUpPuzzle } from "@/lib/session/service";

export async function POST(_req: Request, ctx: RouteContext) {
  return run(async () => {
    const id = await readId(ctx);
    return giveUpPuzzle(getDeps(), id, await getActor());
  });
}
