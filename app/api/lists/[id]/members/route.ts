import { z } from "zod";
import { getUser } from "@/lib/supabase/server";
import { sql } from "@/lib/server/db";
import { appUrl, sendLenlisd } from "@/lib/server/email";
import { poke } from "@/lib/server/poke";

const body = z.object({ email: z.email().max(320), permission: z.enum(["read", "edit"]) });

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await ctx.params;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!z.uuid().safeParse(id).success || !parsed.success) return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  const { permission } = parsed.data;
  const email = parsed.data.email.trim().toLowerCase();

  const [list] = await sql`select id, title from lists where id = ${id} and owner_id = ${user.id} and not deleted`;
  if (!list) return Response.json({ error: "Only the list owner can add people." }, { status: 403 });
  const [me] = await sql`select name, email from profiles where id = ${user.id}`;
  if (me.email.toLowerCase() === email) return Response.json({ error: "You already own this list." }, { status: 400 });

  const [target] = await sql`select id from profiles where lower(email) = ${email}`;
  if (target) {
    await sql`insert into list_members (list_id, user_id, permission) values (${id}, ${target.id}, ${permission})
              on conflict (list_id, user_id) do update set permission = excluded.permission, deleted = false`;
  } else {
    await sql`insert into list_invites (list_id, email, permission, invited_by) values (${id}, ${email}, ${permission}, ${user.id})
              on conflict (list_id, email) do update set permission = excluded.permission, deleted = false`;
  }

  await poke([user.id, ...(target ? [target.id as string] : [])]);
  try {
    await sendLenlisd({
      to: email,
      inviter: me.name || me.email,
      listTitle: list.title,
      link: `${appUrl(new URL(req.url).origin)}/l/${id}`,
      permission,
      newUser: !target,
    });
  } catch (e) {
    console.error("share email failed", e);
    return Response.json({ status: target ? "added" : "invited", emailSent: false });
  }
  return Response.json({ status: target ? "added" : "invited", emailSent: true });
}
