import type postgres from "postgres";
import type { PullRequestV1, PullResponseOKV1, PushRequestV1, ReadonlyJSONValue } from "replicache";
import { randomUUID } from "node:crypto";
import { sql } from "./db";
import { serverMutators, type Ctx } from "./mutators";
import { mutationSchemas, type MutatorName } from "@/lib/replicache/schema";
import { poke, usersForLists } from "./poke";
import { keys } from "@/lib/types";

export class ForbiddenError extends Error { }

type Entry = { version: number; value: ReadonlyJSONValue };
type Cookie = { order: number; cvrID: string };

/* ------------------------------------------------------------------ push */

export async function handlePush(userId: string, req: PushRequestV1) {
  const { clientGroupID, mutations } = req;
  const touchedLists = new Set<string>();
  const touchedUsers = new Set<string>([userId]);

  await sql.begin(async (tx) => {
    await tx`insert into replicache_client_groups (id, user_id) values (${clientGroupID}, ${userId}) on conflict (id) do nothing`;
    const [group] = await tx`select user_id from replicache_client_groups where id = ${clientGroupID} for update`;
    if (group.user_id !== userId) throw new ForbiddenError();

    for (const m of mutations) {
      await tx`insert into replicache_clients (id, client_group_id) values (${m.clientID}, ${clientGroupID}) on conflict (id) do nothing`;
      const [client] = await tx`select client_group_id, last_mutation_id from replicache_clients where id = ${m.clientID} for update`;
      if (client.client_group_id !== clientGroupID) throw new ForbiddenError();

      const expected = (client.last_mutation_id as number) + 1;
      if (m.id < expected) continue; // already processed
      if (m.id > expected) break; // gap: client will resend from the right place

      const schema = mutationSchemas[m.name as MutatorName];
      const parsed = schema?.safeParse(m.args);
      if (parsed?.success) {
        try {
          // Savepoint: a rejected mutation must not poison the rest of the batch.
          await tx.savepoint(async (sp) => {
            const ctx: Ctx = { tx: sp, userId, touchedLists, touchedUsers };
            await (serverMutators[m.name as MutatorName] as (c: Ctx, a: unknown) => Promise<void>)(ctx, parsed.data);
          });
        } catch (e) {
          console.warn(`mutation ${m.name} failed`, e);
        }
      } else {
        console.warn(`mutation ${m.name} rejected: invalid args`);
      }
      // Always advance, even on failure, so one bad mutation can't block the queue.
      await tx`update replicache_clients set last_mutation_id = ${m.id} where id = ${m.clientID}`;
    }
  });

  const recipients = new Set([...touchedUsers, ...(await usersForLists([...touchedLists]))]);
  await poke([...recipients]);
}

/* ------------------------------------------------------------------ pull */

export async function handlePull(userId: string, req: PullRequestV1): Promise<PullResponseOKV1> {
  const { clientGroupID } = req;
  const prevCookie = (req.cookie ?? null) as Cookie | null;

  return sql.begin(async (tx) => {
    await tx`insert into replicache_client_groups (id, user_id) values (${clientGroupID}, ${userId}) on conflict (id) do nothing`;
    const [group] = await tx`select user_id, cvr_version from replicache_client_groups where id = ${clientGroupID} for update`;
    if (group.user_id !== userId) throw new ForbiddenError();

    let prevEntries: Record<string, number> = {};
    let prevClients: Record<string, number> = {};
    let hasPrev = false;
    if (prevCookie?.cvrID) {
      const [prev] = await tx`select entries, client_mutations from replicache_cvr where id = ${prevCookie.cvrID} and client_group_id = ${clientGroupID}`;
      if (prev) {
        prevEntries = prev.entries as Record<string, number>;
        prevClients = prev.client_mutations as Record<string, number>;
        hasPrev = true;
      }
    }

    const current = await loadVisible(tx, userId);
    const clientRows = await tx`select id, last_mutation_id from replicache_clients where client_group_id = ${clientGroupID}`;
    const currentClients: Record<string, number> = Object.fromEntries(clientRows.map((r) => [r.id as string, r.last_mutation_id as number]));

    const patch: PullResponseOKV1["patch"] = [];
    if (!hasPrev) patch.push({ op: "clear" });
    for (const [key, { version, value }] of current) {
      if (prevEntries[key] !== version) patch.push({ op: "put", key, value });
    }
    for (const key of Object.keys(prevEntries)) {
      if (!current.has(key)) patch.push({ op: "del", key });
    }
    const lastMutationIDChanges: Record<string, number> = {};
    for (const [id, n] of Object.entries(currentClients)) {
      if (prevClients[id] !== n) lastMutationIDChanges[id] = n;
    }

    if (hasPrev && patch.length === 0 && Object.keys(lastMutationIDChanges).length === 0) {
      return { cookie: prevCookie, lastMutationIDChanges: {}, patch: [] };
    }

    const order = (group.cvr_version as number) + 1;
    const cvrID = randomUUID();
    const entries = Object.fromEntries([...current].map(([k, v]) => [k, v.version]));
    await tx`update replicache_client_groups set cvr_version = ${order} where id = ${clientGroupID}`;
    await tx`insert into replicache_cvr (id, client_group_id, "order", entries, client_mutations)
             values (${cvrID}, ${clientGroupID}, ${order}, ${tx.json(entries)}, ${tx.json(currentClients)})`;
    await tx`delete from replicache_cvr where client_group_id = ${clientGroupID} and "order" < ${order - 5}`;

    return { cookie: { order, cvrID }, lastMutationIDChanges, patch };
  });
}

/* Everything this user is allowed to see, keyed by Replicache key. */
async function loadVisible(tx: postgres.TransactionSql, userId: string) {
  const out = new Map<string, Entry>();
  const put = (key: string, version: unknown, value: ReadonlyJSONValue) => out.set(key, { version: Number(version), value });

  const [profile] = await tx`select id, name, email, version from profiles where id = ${userId}`;
  if (profile) put(keys.profile, profile.version, { id: profile.id, name: profile.name, email: profile.email });

  for (const f of await tx`select id, name, parent_id, sort_key, version from folders where owner_id = ${userId} and not deleted`) {
    put(keys.folder(f.id), f.version, { id: f.id, name: f.name, parentId: f.parent_id, sortKey: f.sort_key });
  }

  const lists = await tx`
    select l.id, l.owner_id, l.folder_id, l.title, l.is_private, l.show_checkboxes, l.show_quantity, l.sort_key,
           m.permission, greatest(l.version, coalesce(m.version, 0)) as version
    from lists l
    left join list_members m on m.list_id = l.id and m.user_id = ${userId} and not m.deleted
    where l.id in (select visible_list_ids(${userId}))`;
  for (const l of lists) {
    const owner = l.owner_id === userId;
    put(keys.list(l.id), l.version, {
      id: l.id,
      ownerId: l.owner_id,
      folderId: owner ? l.folder_id : null,
      title: l.title,
      isPrivate: l.is_private,
      showCheckboxes: l.show_checkboxes,
      showQuantity: l.show_quantity,
      sortKey: l.sort_key,
      myRole: owner ? "owner" : l.permission,
    });
  }

  for (const i of await tx`
    select id, list_id, text, checked, quantity, sort_key, version from items
    where not deleted and list_id in (select visible_list_ids(${userId}))`) {
    put(keys.item(i.list_id, i.id), i.version, { id: i.id, listId: i.list_id, text: i.text, checked: i.checked, quantity: i.quantity, sortKey: i.sort_key });
  }

  for (const m of await tx`
    select l.id as list_id, p.id as user_id, p.name,
           case when l.owner_id = ${userId} or p.id = ${userId} then p.email else null end as email,
           'owner' as permission, greatest(l.version, p.version) as version
    from lists l join profiles p on p.id = l.owner_id
    where l.id in (select visible_list_ids(${userId}))
    union all
    select m.list_id, p.id, p.name,
           case when l.owner_id = ${userId} or p.id = ${userId} then p.email else null end,
           m.permission, greatest(m.version, p.version)
    from list_members m
    join lists l on l.id = m.list_id
    join profiles p on p.id = m.user_id
    where not m.deleted and m.list_id in (select visible_list_ids(${userId}))`) {
    put(keys.member(m.list_id, m.user_id), m.version, {
      listId: m.list_id,
      userId: m.user_id,
      name: m.name,
      email: m.email,
      permission: m.permission,
    });
  }

  for (const i of await tx`
    select i.list_id, i.email, i.permission, i.version from list_invites i
    join lists l on l.id = i.list_id and not l.deleted
    where l.owner_id = ${userId} and not i.deleted`) {
    put(keys.invite(i.list_id, i.email), i.version, { listId: i.list_id, email: i.email, permission: i.permission });
  }

  return out;
}
