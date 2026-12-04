import { getUser } from "@/lib/supabase/server";
import { ForbiddenError, handlePull } from "@/lib/server/replicache";
import type { PullRequestV1 } from "replicache";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const body = (await req.json()) as PullRequestV1;
  if (typeof body?.clientGroupID !== "string") return new Response("Bad request", { status: 400 });
  try {
    return Response.json(await handlePull(user.id, body));
  } catch (e) {
    if (e instanceof ForbiddenError) return new Response("Forbidden", { status: 403 });
    console.error(e);
    return new Response("Server error", { status: 500 });
  }
}
