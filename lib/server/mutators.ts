import type postgres from "postgres";
import type { MutatorArgs, MutatorName } from "@/lib/replicache/schema";
import type { Role } from "@/lib/types";

type Tx = postgres.TransactionSql;

export type Ctx = {
  tx: Tx;
  userId: string;
  /** Lists / users whose clients should be poked after commit. */
  touchedLists: Set<string>;
  touchedUsers: Set<string>;
};

async function listRole(ctx: Ctx, listId: string): Promise<Role | null> {
  const [row] = await ctx.tx`
    select l.owner_id, m.permission
    from lists l
    left join list_members m on m.list_id = l.id and m.user_id = ${ctx.userId} and not m.deleted
    where l.id = ${listId} and not l.deleted`;
  if (!row) return null;
  if (row.owner_id === ctx.userId) return "owner";
  return (row.permission as Role | null) ?? null;
}

const canEdit = (r: Role | null) => r === "owner" || r === "edit";

async function ownsFolder(ctx: Ctx, folderId: string | null) {
  if (!folderId) return true;
  const [row] = await ctx.tx`select 1 as ok from folders where id = ${folderId} and owner_id = ${ctx.userId} and not deleted`;
  return !!row;
}

async function itemList(ctx: Ctx, itemId: string) {
  const [row] = await ctx.tx`select list_id from items where id = ${itemId} and not deleted`;
  return (row?.list_id as string | undefined) ?? null;
}

export const serverMutators: { [K in MutatorName]: (ctx: Ctx, args: MutatorArgs[K]) => Promise<void> } = {
  async createFolder({ tx, userId }, a) {
    if (a.parentId) {
      const [p] = await tx`select 1 as ok from folders where id = ${a.parentId} and owner_id = ${userId} and not deleted`;
      if (!p) return;
    }
    await tx`insert into folders (id, owner_id, parent_id, name, sort_key)
             values (${a.id}, ${userId}, ${a.parentId}, ${a.name}, ${a.sortKey}) on conflict (id) do nothing`;
  },
  async renameFolder({ tx, userId }, a) {
    await tx`update folders set name = ${a.name} where id = ${a.id} and owner_id = ${userId} and not deleted`;
  },
  async deleteFolder({ tx, userId }, a) {
    const tree = await tx`
      with recursive tree as (
        select id from folders where id = ${a.id} and owner_id = ${userId} and not deleted
        union all
        select f.id from folders f join tree t on f.parent_id = t.id where not f.deleted
      ) select id from tree`;
    if (tree.length === 0) return;
    const ids = tree.map((r) => r.id as string);
    const [root] = await tx`select parent_id from folders where id = ${a.id}`;
    await tx`update lists set folder_id = ${root.parent_id} where owner_id = ${userId} and folder_id in ${tx(ids)}`;
    await tx`update folders set deleted = true where id in ${tx(ids)}`;
  },

  async createList(ctx, a) {
    if (!(await ownsFolder(ctx, a.folderId))) return;
    await ctx.tx`insert into lists (id, owner_id, folder_id, title, sort_key)
                 values (${a.id}, ${ctx.userId}, ${a.folderId}, ${a.title}, ${a.sortKey}) on conflict (id) do nothing`;
    ctx.touchedLists.add(a.id);
  },
  async updateList(ctx, a) {
    const role = await listRole(ctx, a.id);
    const settings = a.isPrivate !== undefined || a.showCheckboxes !== undefined;
    if (!role || (settings && role !== "owner") || (a.title !== undefined && !canEdit(role))) return;
    await ctx.tx`update lists set
        title = coalesce(${a.title ?? null}::text, title),
        is_private = coalesce(${a.isPrivate ?? null}::boolean, is_private),
        show_checkboxes = coalesce(${a.showCheckboxes ?? null}::boolean, show_checkboxes),
        show_quantity = coalesce(${a.showQuantity ?? null}::boolean, show_quantity)
      where id = ${a.id}`;
    ctx.touchedLists.add(a.id);
  },
  async moveList(ctx, a) {
    if ((await listRole(ctx, a.id)) !== "owner" || !(await ownsFolder(ctx, a.folderId))) return;
    await ctx.tx`update lists set folder_id = ${a.folderId}, sort_key = ${a.sortKey} where id = ${a.id}`;
  },
  async deleteList(ctx, a) {
    if ((await listRole(ctx, a.id)) !== "owner") return;
    ctx.touchedLists.add(a.id); // collect members before they lose access
    await ctx.tx`update lists set deleted = true where id = ${a.id}`;
  },

  async createItem(ctx, a) {
    if (!canEdit(await listRole(ctx, a.listId))) return;
    await ctx.tx`insert into items (id, list_id, text, sort_key) values (${a.id}, ${a.listId}, ${a.text}, ${a.sortKey})
                 on conflict (id) do nothing`;
    ctx.touchedLists.add(a.listId);
  },
  async updateItem(ctx, a) {
    const listId = await itemList(ctx, a.id);
    if (!listId || !canEdit(await listRole(ctx, listId))) return;
    await ctx.tx`update items set text = coalesce(${a.text ?? null}::text, text),
                 checked = coalesce(${a.checked ?? null}::boolean, checked),
                 quantity = coalesce(${a.quantity ?? null}::numeric, quantity)
                  where id = ${a.id}`;
    ctx.touchedLists.add(listId);
  },
  async moveItem(ctx, a) {
    const listId = await itemList(ctx, a.id);
    if (!listId || !canEdit(await listRole(ctx, listId))) return;
    await ctx.tx`update items set sort_key = ${a.sortKey} where id = ${a.id}`;
    ctx.touchedLists.add(listId);
  },
  async deleteItem(ctx, a) {
    const listId = await itemList(ctx, a.id);
    if (!listId || !canEdit(await listRole(ctx, listId))) return;
    await ctx.tx`update items set deleted = true where id = ${a.id}`;
    ctx.touchedLists.add(listId);
  },

  async setMemberPermission(ctx, a) {
    if ((await listRole(ctx, a.listId)) !== "owner") return;
    await ctx.tx`update list_members set permission = ${a.permission}
                 where list_id = ${a.listId} and user_id = ${a.userId} and not deleted`;
    ctx.touchedLists.add(a.listId);
  },
  async removeMember(ctx, a) {
    const role = await listRole(ctx, a.listId);
    const self = a.userId === ctx.userId;
    if (!role || (role !== "owner" && !self) || (role === "owner" && self)) return;
    await ctx.tx`update list_members set deleted = true where list_id = ${a.listId} and user_id = ${a.userId}`;
    ctx.touchedLists.add(a.listId);
    ctx.touchedUsers.add(a.userId);
  },
  async removeInvite(ctx, a) {
    if ((await listRole(ctx, a.listId)) !== "owner") return;
    await ctx.tx`delete from list_invites where list_id = ${a.listId} and email = ${a.email}`;
    ctx.touchedLists.add(a.listId);
  },

  async updateProfile({ tx, userId }, a) {
    await tx`update profiles set name = ${a.name} where id = ${userId}`;
  },
};
