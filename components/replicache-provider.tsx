"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { Replicache } from "replicache";
import { makeMutators, type Mutators } from "@/lib/replicache/mutators";
import { createClient } from "@/lib/supabase/client";
import { keys } from "@/lib/types";

type Rep = Replicache<Mutators>;
type Value = { rep: Rep | null; userId: string; hasSynced: boolean };

const Ctx = createContext<Value>({ rep: null, userId: "", hasSynced: false });
export const useReplicache = () => useContext(Ctx);

export function ReplicacheProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const [rep, setRep] = useState<Rep | null>(null);
  const [hasSynced, setHasSynced] = useState(false);

  useEffect(() => {
    // One local database per user, stored in IndexedDB: this is what makes the app work offline.
    const r = new Replicache({
      name: `lenlis-${userId}`,
      pushURL: "/api/replicache/push",
      pullURL: "/api/replicache/pull",
      mutators: makeMutators(userId),
      // Safety net in case a realtime poke is missed.
      pullInterval: 60_000,
    });
    setRep(r);

    // The user's own profile row always arrives in the first pull, so its presence means "we have data".
    const unsubscribe = r.subscribe((tx) => tx.has(keys.profile), { onData: setHasSynced });

    // Realtime: the server broadcasts an empty "poke" after any change that affects this user.
    const supabase = createClient();
    const channel = supabase
      .channel(`poke:${userId}`)
      .on("broadcast", { event: "poke" }, () => void r.pull())
      .subscribe();

    const wake = () => void r.pull();
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && wake());

    return () => {
      unsubscribe();
      window.removeEventListener("online", wake);
      void supabase.removeChannel(channel);
      void r.close();
    };
  }, [userId]);

  return <Ctx.Provider value={{ rep, userId, hasSynced }}>{children}</Ctx.Provider>;
}
