"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { generateKeyBetween } from "fractional-indexing";
import { ChevronLeft, Folder as FolderIcon, FolderPlus, Lock, MoreHorizontal, Plus, Users } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConfirmDialog, MoveDialog, NameDialog } from "@/components/dialogs";
import { useReplicache } from "@/components/replicache-provider";
import { useFolders, useItemCounts, useLists } from "@/lib/replicache/hooks";
import { folderPath } from "@/lib/tree";
import type { Folder, List } from "@/lib/types";

const MenuButton = (
  <Button variant="ghost" size="icon-sm" aria-label="More actions" className="text-muted-foreground" />
);

export function HomeView() {
  const { rep, hasSynced } = useReplicache();
  const router = useRouter();
  const folderId = useSearchParams().get("folder");
  const folders = useFolders();
  const lists = useLists();
  const counts = useItemCounts();

  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [renaming, setRenaming] = useState<Folder | null>(null);
  const [deletingFolder, setDeletingFolder] = useState<Folder | null>(null);
  const [moving, setMoving] = useState<List | null>(null);
  const [deletingList, setDeletingList] = useState<List | null>(null);

  if (!rep || !folders || !lists || !counts) return <p className="text-sm text-muted-foreground">Loading…</p>;

  const current = folderId ? folders.find((f) => f.id === folderId) : undefined;
  if (folderId && !current) {
    return hasSynced ? (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-muted-foreground">This folder doesn&apos;t exist anymore.</p>
        <Link href="/" className={buttonVariants({ variant: "outline", size: "sm" })}>
          Back to all lists
        </Link>
      </div>
    ) : (
      <p className="text-sm text-muted-foreground">Loading…</p>
    );
  }

  const path = folderPath(folders, folderId);
  const subfolders = folders.filter((f) => f.parentId === (folderId ?? null));
  const mine = lists.filter((l) => l.myRole === "owner" && l.folderId === (folderId ?? null));
  const shared = folderId ? [] : lists.filter((l) => l.myRole !== "owner");
  const isEmpty = subfolders.length === 0 && mine.length === 0 && shared.length === 0;

  const lastKey = (arr: { sortKey: string }[]) => (arr.length ? arr[arr.length - 1].sortKey : null);

  const createList = async () => {
    const id = crypto.randomUUID();
    await rep.mutate.createList({ id, title: "", folderId: folderId ?? null, sortKey: generateKeyBetween(lastKey(mine), null) });
    router.push(`/list?id=${id}`);
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-3">
        {current && (
          <Link
            href={current.parentId ? `/?folder=${current.parentId}` : "/"}
            className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="size-4" /> {path.length > 1 ? path[path.length - 2].name : "All lists"}
          </Link>
        )}
        <div className="flex items-center justify-between gap-3">
          <h1 className="truncate text-2xl font-semibold tracking-tight">{current ? current.name : "My lists"}</h1>
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" size="icon" aria-label="New folder" onClick={() => setNewFolderOpen(true)}>
              <FolderPlus />
            </Button>
            <Button onClick={createList}>
              <Plus /> New list
            </Button>
          </div>
        </div>
      </div>

      {isEmpty && (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          Nothing here yet. Create a list to get started.
        </p>
      )}

      {(subfolders.length > 0 || mine.length > 0) && (
        <ul className="flex flex-col divide-y rounded-xl border">
          {subfolders.map((f) => (
            <li key={f.id} className="flex items-center gap-1 pr-1.5">
              <Link href={`/?folder=${f.id}`} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3.5">
                <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate font-medium">{f.name}</span>
              </Link>
              <DropdownMenu>
                <DropdownMenuTrigger render={MenuButton}>
                  <MoreHorizontal />
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem onClick={() => setRenaming(f)}>Rename</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => setDeletingFolder(f)}>
                    Delete folder
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          ))}
          {mine.map((l) => (
            <ListRow key={l.id} list={l} count={counts[l.id] ?? 0}>
              <DropdownMenu>
                <DropdownMenuTrigger render={MenuButton}>
                  <MoreHorizontal />
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem onClick={() => setMoving(l)}>Move to folder…</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => setDeletingList(l)}>
                    Delete list
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </ListRow>
          ))}
        </ul>
      )}

      {shared.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">Shared with me</h2>
          <ul className="flex flex-col divide-y rounded-xl border">
            {shared.map((l) => (
              <ListRow key={l.id} list={l} count={counts[l.id] ?? 0} />
            ))}
          </ul>
        </section>
      )}

      <NameDialog
        open={newFolderOpen}
        onOpenChange={setNewFolderOpen}
        title="New folder"
        submitLabel="Create folder"
        onSubmit={(name) =>
          rep.mutate.createFolder({ id: crypto.randomUUID(), name, parentId: folderId ?? null, sortKey: generateKeyBetween(lastKey(subfolders), null) })
        }
      />
      <NameDialog
        key={renaming?.id}
        open={!!renaming}
        onOpenChange={(o) => !o && setRenaming(null)}
        title="Rename folder"
        initial={renaming?.name}
        submitLabel="Save"
        onSubmit={(name) => renaming && rep.mutate.renameFolder({ id: renaming.id, name })}
      />
      <ConfirmDialog
        open={!!deletingFolder}
        onOpenChange={(o) => !o && setDeletingFolder(null)}
        title={`Delete “${deletingFolder?.name}”?`}
        description="The folder and any subfolders are removed. Lists inside move up one level; no lists are deleted."
        confirmLabel="Delete folder"
        onConfirm={() => deletingFolder && rep.mutate.deleteFolder({ id: deletingFolder.id })}
      />
      <MoveDialog
        key={moving?.id}
        open={!!moving}
        onOpenChange={(o) => !o && setMoving(null)}
        folders={folders}
        currentFolderId={moving?.folderId ?? null}
        onMove={(target) => {
          if (!moving) return;
          const siblings = lists.filter((l) => l.myRole === "owner" && l.folderId === target);
          rep.mutate.moveList({ id: moving.id, folderId: target, sortKey: generateKeyBetween(lastKey(siblings), null) });
        }}
      />
      <ConfirmDialog
        open={!!deletingList}
        onOpenChange={(o) => !o && setDeletingList(null)}
        title={`Delete “${deletingList?.title || "Untitled list"}”?`}
        description="This removes the list for you and everyone it's shared with."
        confirmLabel="Delete list"
        onConfirm={() => deletingList && rep.mutate.deleteList({ id: deletingList.id })}
      />
    </div>
  );
}

function ListRow({ list, count, children }: { list: List; count: number; children?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-1 pr-1.5">
      <Link href={`/list?id=${list.id}`} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3.5">
        <span className="min-w-0 flex-1">
          <span className={`block truncate font-medium ${list.title ? "" : "text-muted-foreground"}`}>{list.title || "Untitled list"}</span>
          <span className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
            {count} {count === 1 ? "item" : "items"}
            {list.isPrivate && (
              <span className="flex items-center gap-1">
                <Lock className="size-3" /> Private
              </span>
            )}
            {list.myRole !== "owner" && (
              <span className="flex items-center gap-1">
                <Users className="size-3" /> {list.myRole === "edit" ? "Can edit" : "View only"}
              </span>
            )}
          </span>
        </span>
      </Link>
      {children}
    </li>
  );
}
