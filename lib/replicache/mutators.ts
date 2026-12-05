import type { WriteTransaction } from "replicache";
import type { MutatorArgs } from "./schema";
import { keys, type Folder, type Invite, type Item, type List, type Member, type Profile } from "@/lib/types";

const get = async <T>(tx: WriteTransaction, key: string) => (await tx.get(key)) as unknown as T | undefined;
const scan = async <T>(tx: WriteTransaction, prefix: string) =>
  (await tx.scan({ prefix }).values().toArray()) as unknown as T[];

/**
 * Client-side (optimistic) mutators. The server re-runs the same named mutations
 * authoritatively (lib/server/mutators.ts); after the next pull Replicache rebases
 * the local state on top of whatever the server decided.
 */
export function makeMutators(userId: string) {
  const canEdit = (l: List | undefined) => !!l && (l.myRole === "owner" || l.myRole === "edit");

  return {
    async createFolder(tx: WriteTransaction, a: MutatorArgs["createFolder"]) {
      await tx.set(keys.folder(a.id), { id: a.id, name: a.name, parentId: a.parentId, sortKey: a.sortKey } satisfies Folder);
    },
    async renameFolder(tx: WriteTransaction, a: MutatorArgs["renameFolder"]) {
      const f = await get<Folder>(tx, keys.folder(a.id));
      if (f) await tx.set(keys.folder(a.id), { ...f, name: a.name });
    },
    async deleteFolder(tx: WriteTransaction, a: MutatorArgs["deleteFolder"]) {
      const folders = await scan<Folder>(tx, "folder/");
      const root = folders.find((f) => f.id === a.id);
      if (!root) return;
      const doomed = new Set([a.id]);
      for (let grew = true; grew;) {
        grew = false;
        for (const f of folders) {
          if (f.parentId && doomed.has(f.parentId) && !doomed.has(f.id)) {
            doomed.add(f.id);
            grew = true;
          }
        }
      }
      for (const id of doomed) await tx.del(keys.folder(id));
      for (const l of await scan<List>(tx, "list/")) {
        if (l.folderId && doomed.has(l.folderId)) await tx.set(keys.list(l.id), { ...l, folderId: root.parentId });
      }
    },

    async createList(tx: WriteTransaction, a: MutatorArgs["createList"]) {
      await tx.set(keys.list(a.id), {
        id: a.id,
        ownerId: userId,
        folderId: a.folderId,
        title: a.title,
        isPrivate: false,
        showCheckboxes: true,
        showQuantity: false,
        sortKey: a.sortKey,
        myRole: "owner",
      } satisfies List);
    },
    async updateList(tx: WriteTransaction, a: MutatorArgs["updateList"]) {
      const l = await get<List>(tx, keys.list(a.id));
      if (!l) return;
      const settings = a.isPrivate !== undefined || a.showCheckboxes !== undefined;
      if (settings && l.myRole !== "owner") return;
      if (a.title !== undefined && !canEdit(l)) return;
      await tx.set(keys.list(a.id), {
        ...l,
        title: a.title ?? l.title,
        isPrivate: a.isPrivate ?? l.isPrivate,
        showCheckboxes: a.showCheckboxes ?? l.showCheckboxes,
        showQuantity: a.showQuantity ?? l.showQuantity,
      });
    },
    async moveList(tx: WriteTransaction, a: MutatorArgs["moveList"]) {
      const l = await get<List>(tx, keys.list(a.id));
      if (l?.myRole === "owner") await tx.set(keys.list(a.id), { ...l, folderId: a.folderId, sortKey: a.sortKey });
    },
    async deleteList(tx: WriteTransaction, a: MutatorArgs["deleteList"]) {
      const l = await get<List>(tx, keys.list(a.id));
      if (l?.myRole !== "owner") return;
      await tx.del(keys.list(a.id));
      for (const k of await tx.scan({ prefix: keys.itemsOf(a.id) }).keys().toArray()) await tx.del(k);
      for (const k of await tx.scan({ prefix: keys.membersOf(a.id) }).keys().toArray()) await tx.del(k);
      for (const k of await tx.scan({ prefix: keys.invitesOf(a.id) }).keys().toArray()) await tx.del(k);
    },

    async createItem(tx: WriteTransaction, a: MutatorArgs["createItem"]) {
      if (!canEdit(await get<List>(tx, keys.list(a.listId)))) return;
      await tx.set(keys.item(a.listId, a.id), { id: a.id, listId: a.listId, text: a.text, checked: false, quantity: null, sortKey: a.sortKey } satisfies Item);
    },
    async updateItem(tx: WriteTransaction, a: MutatorArgs["updateItem"]) {
      const found = await findItem(tx, a.id);
      if (!found || !canEdit(await get<List>(tx, keys.list(found.item.listId)))) return;
      await tx.set(found.key, { ...found.item, text: a.text ?? found.item.text, checked: a.checked ?? found.item.checked, quantity: a.quantity ?? found.item.quantity });
    },
    async moveItem(tx: WriteTransaction, a: MutatorArgs["moveItem"]) {
      const found = await findItem(tx, a.id);
      if (!found || !canEdit(await get<List>(tx, keys.list(found.item.listId)))) return;
      await tx.set(found.key, { ...found.item, sortKey: a.sortKey });
    },
    async deleteItem(tx: WriteTransaction, a: MutatorArgs["deleteItem"]) {
      const found = await findItem(tx, a.id);
      if (!found || !canEdit(await get<List>(tx, keys.list(found.item.listId)))) return;
      await tx.del(found.key);
    },

    async setMemberPermission(tx: WriteTransaction, a: MutatorArgs["setMemberPermission"]) {
      const l = await get<List>(tx, keys.list(a.listId));
      const m = await get<Member>(tx, keys.member(a.listId, a.userId));
      if (l?.myRole === "owner" && m && m.permission !== "owner") await tx.set(keys.member(a.listId, a.userId), { ...m, permission: a.permission });
    },
    async removeMember(tx: WriteTransaction, a: MutatorArgs["removeMember"]) {
      const l = await get<List>(tx, keys.list(a.listId));
      if (!l) return;
      if (a.userId === userId && l.myRole !== "owner") {
        // leaving a shared list: it disappears from this device
        await tx.del(keys.list(a.listId));
        for (const k of await tx.scan({ prefix: keys.itemsOf(a.listId) }).keys().toArray()) await tx.del(k);
        for (const k of await tx.scan({ prefix: keys.membersOf(a.listId) }).keys().toArray()) await tx.del(k);
      } else if (l.myRole === "owner" && a.userId !== userId) {
        await tx.del(keys.member(a.listId, a.userId));
      }
    },
    async removeInvite(tx: WriteTransaction, a: MutatorArgs["removeInvite"]) {
      const l = await get<List>(tx, keys.list(a.listId));
      if (l?.myRole === "owner") await tx.del(keys.invite(a.listId, a.email));
    },

    async updateProfile(tx: WriteTransaction, a: MutatorArgs["updateProfile"]) {
      const p = await get<Profile>(tx, keys.profile);
      if (p) await tx.set(keys.profile, { ...p, name: a.name });
    },
  };
}

export type Mutators = ReturnType<typeof makeMutators>;

async function findItem(tx: WriteTransaction, id: string) {
  for await (const [key, value] of tx.scan({ prefix: "item/" }).entries()) {
    if ((value as unknown as Item).id === id) return { key, item: value as unknown as Item };
  }
  return undefined;
}

export type { Invite };
