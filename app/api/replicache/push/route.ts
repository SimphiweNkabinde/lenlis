import { getUser } from "@/lib/supabase/server";
import { ForbiddenError, handlePush } from "@/lib/server/replicache";
import type { PushRequestV1 } from "replicache";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const body = (await req.json()) as PushRequestV1;
  if (typeof body?.clientGroupID !== "string" || !Array.isArray(body.mutations)) {
    return new Response("Bad request", { status: 400 });
  }
  try {
    await handlePush(user.id, body);
    return new Response(null, { status: 200 });
  } catch (e) {
    if (e instanceof ForbiddenError) return new Response("Forbidden", { status: 403 });
    console.error(e);
    return new Response("Server error", { status: 500 });
  }
}
