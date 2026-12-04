"use client";

import { useSubscribe } from "replicache-react";
import type { ReadTransaction } from "replicache";
import { useReplicache } from "@/components/replicache-provider";
import { keys, type Folder, type Invite, type Item, type List, type Member, type Profile } from "@/lib/types";

// Each hook returns `undefined` until the local database has answered.

function useQuery<T>(query: (tx: ReadTransaction) => Promise<T>, deps: unknown[]) {
  const { rep } = useReplicache();
  return useSubscribe(rep, query, { dependencies: deps });
}

const bySortKey = <T extends { sortKey: string; id: string }>(a: T, b: T) =>
  a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : a.id < b.id ? -1 : 1;

const scanValues = async <T>(tx: ReadTransaction, prefix: string) =>
  (await tx.scan({ prefix }).values().toArray()) as unknown as T[];

export const useProfile = () =>
  useQuery(async (tx) => ((await tx.get(keys.profile)) as unknown as Profile | undefined) ?? null, []);

export const useFolders = () =>
  useQuery(async (tx) => (await scanValues<Folder>(tx, "folder/")).sort(bySortKey), []);

export const useLists = () =>
  useQuery(async (tx) => (await scanValues<List>(tx, "list/")).sort(bySortKey), []);

export const useList = (id: string) =>
  useQuery(async (tx) => ((await tx.get(keys.list(id))) as unknown as List | undefined) ?? null, [id]);

export const useItems = (listId: string) =>
  useQuery(async (tx) => (await scanValues<Item>(tx, keys.itemsOf(listId))).sort(bySortKey), [listId]);

export const useMembers = (listId: string) =>
  useQuery(async (tx) => (await scanValues<Member>(tx, keys.membersOf(listId))).sort((a, b) => (a.permission === "owner" ? -1 : b.permission === "owner" ? 1 : a.name.localeCompare(b.name))), [listId]);

export const useInvites = (listId: string) =>
  useQuery(async (tx) => (await scanValues<Invite>(tx, keys.invitesOf(listId))).sort((a, b) => a.email.localeCompare(b.email)), [listId]);

export const useItemCounts = () =>
  useQuery(async (tx) => {
    const counts: Record<string, number> = {};
    for (const key of await tx.scan({ prefix: "item/" }).keys().toArray()) {
      const listId = key.split("/")[1];
      counts[listId] = (counts[listId] ?? 0) + 1;
    }
    return counts;
  }, []);
