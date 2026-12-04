"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CloudOff, Folder, ListChecks, Settings } from "lucide-react";
import { useFolders, useProfile } from "@/lib/replicache/hooks";
import { flattenFolders } from "@/lib/tree";
import { useOnline } from "@/hooks/use-online";
import { cn } from "@/lib/utils";
import Image from "next/image";

function FolderNav() {
  const folders = useFolders();
  const active = useSearchParams().get("folder");
  const linkCls = (on: boolean) =>
    cn("flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-accent", on && "bg-accent font-medium");
  return (
    <nav className="flex flex-col gap-0.5" aria-label="Folders">
      <Link href="/" className={linkCls(!active)}>
        <ListChecks className="size-4" /> All lists
      </Link>
      {flattenFolders(folders ?? []).map(({ folder, depth }) => (
        <Link
          key={folder.id}
          href={`/?folder=${folder.id}`}
          className={linkCls(active === folder.id)}
          style={{ paddingLeft: `${0.75 + depth * 0.9}rem` }}
        >
          <Folder className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate">{folder.name}</span>
        </Link>
      ))}
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const online = useOnline();
  const profile = useProfile();
  const initial = (profile?.name || profile?.email || "?").charAt(0).toUpperCase();

  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col md:flex-row">
      <aside className="hidden w-56 shrink-0 flex-col gap-6 border-r p-4 md:flex">
        <Link href="/" className="flex items-center gap-2 px-3 pt-1 font-semibold">
          <Image width={20} height={20} className="size-5" src="/icons/icon-192.png" alt="lenlis logo" /> Lenlis
        </Link>
        <Suspense>
          <FolderNav />
        </Suspense>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b bg-background/90 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 backdrop-blur">
          <Link href="/" className="flex items-center gap-2 font-semibold md:invisible">
            <Image width={20} height={20} className="size-5" src="/icons/icon-192.png" alt="lenlis logo" />  Lenlis
          </Link>
          <div className="flex items-center gap-2">
            {!online && (
              <span className="flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
                <CloudOff className="size-3.5" /> Offline · changes will sync
              </span>
            )}
            <Link
              href="/settings"
              aria-label="Profile settings"
              className="flex size-8 items-center justify-center rounded-full bg-secondary text-sm font-medium hover:bg-accent"
            >
              {profile ? initial : <Settings className="size-4" />}
            </Link>
          </div>
        </header>
        <main className="flex-1 px-4 py-5 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}
