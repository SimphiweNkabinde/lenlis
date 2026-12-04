import { randomUUID } from "node:crypto";
import { generateKeyBetween } from "fractional-indexing";
import { z } from "zod";
import { getUser } from "@/lib/supabase/server";
import { sql } from "@/lib/server/db";
import { poke } from "@/lib/server/poke";

/**
 * Copy a list into the caller's own lists.
 * Public lists: any signed-in user. Private lists: owner or collaborators only.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return Response.json({ error: "Sign in to copy lists." }, { status: 401 });
  const { id } = await ctx.params;
  const { folderId = null } = (await req.json().catch(() => ({}))) as { folderId?: string | null };
  if (!z.uuid().safeParse(id).success) return Response.json({ error: "List not found." }, { status: 404 });

  const [list] = await sql`
    select l.id, l.owner_id, l.title, l.is_private, l.show_checkboxes,
           exists (select 1 from list_members m where m.list_id = l.id and m.user_id = ${user.id} and not m.deleted) as is_member
    from lists l where l.id = ${id} and not l.deleted`;
  const owner = list?.owner_id === user.id;
  if (!list || (list.is_private && !owner && !list.is_member)) return Response.json({ error: "List not found." }, { status: 404 });

  if (folderId) {
    const [f] = await sql`select 1 as ok from folders where id = ${folderId} and owner_id = ${user.id} and not deleted`;
    if (!f) return Response.json({ error: "Folder not found." }, { status: 400 });
  }

  const newId = randomUUID();
  await sql.begin(async (tx) => {
    const [last] = await tx`select max(sort_key) as k from lists where owner_id = ${user.id} and folder_id is not distinct from ${folderId} and not deleted`;
    await tx`insert into lists (id, owner_id, folder_id, title, is_private, show_checkboxes, sort_key)
             values (${newId}, ${user.id}, ${folderId}, ${owner ? `${list.title} (copy)` : list.title}, ${list.is_private}, ${list.show_checkboxes},
                     ${generateKeyBetween((last?.k as string | null) ?? null, null)})`;
    await tx`insert into items (id, list_id, text, checked, sort_key)
             select gen_random_uuid(), ${newId}, text, false, sort_key from items where list_id = ${id} and not deleted`;
  });

  await poke([user.id]);
  return Response.json({ id: newId });
}
