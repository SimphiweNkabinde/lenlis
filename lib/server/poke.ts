import { sql } from "./db";

/**
 * Tell connected clients to pull. Uses Supabase Realtime's broadcast REST endpoint.
 * The payload is empty: pokes carry no data, clients simply re-run an authenticated pull.
 */
export async function poke(userIds: string[]) {
  if (userIds.length === 0) return;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return;
  try {
    await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: userIds.map((id) => ({ topic: `poke:${id}`, event: "poke", payload: {}, private: false })),
      }),
    });
  } catch (e) {
    console.warn("poke failed", e);
  }
}

/** Everyone who can currently (or until just now could) see any of these lists. */
export async function usersForLists(listIds: string[]) {
  if (listIds.length === 0) return [];
  const rows = await sql`
    select owner_id as uid from lists where id in ${sql(listIds)}
    union
    select user_id as uid from list_members where list_id in ${sql(listIds)}`;
  return rows.map((r) => r.uid as string);
}
