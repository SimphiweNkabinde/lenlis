"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { generateKeyBetween } from "fractional-indexing";
import { ChevronLeft, Copy, GripVertical, Lock, LogOut, MoreHorizontal, Plus, Settings2, Share2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/dialogs";
import { ListSettingsDialog } from "@/components/list-settings-dialog";
import { useReplicache } from "@/components/replicache-provider";
import { ShareDialog } from "@/components/share-dialog";
import { useItems, useList } from "@/lib/replicache/hooks";
import type { Item, List } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Input as BaseUIInput } from "@base-ui/react";
import ListMetrics from "./list-metrics";

export function ListView() {
  const id = useSearchParams().get("id") ?? "";
  const { hasSynced } = useReplicache();
  const list = useList(id);

  if (list === undefined || (list === null && !hasSynced)) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (list === null) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-start gap-3">
        <p className="text-sm text-muted-foreground">This list doesn&apos;t exist, or you no longer have access to it.</p>
        <Link href="/" className={buttonVariants({ variant: "outline", size: "sm" })}>
          Back to all lists
        </Link>
      </div>
    );
  }
  return <ListEditor key={list.id} list={list} />;
}

function ListEditor({ list }: { list: List }) {
  const { rep, userId } = useReplicache();
  const router = useRouter();
  const items = useItems(list.id) ?? [];

  const isOwner = list.myRole === "owner";
  const canEdit = list.myRole !== "read";

  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const [newText, setNewText] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const addRef = useRef<HTMLInputElement>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const commitTitle = () => {
    if (titleDraft !== null && titleDraft.trim() !== list.title) rep?.mutate.updateList({ id: list.id, title: titleDraft.trim() });
    setTitleDraft(null);
  };

  const addItem = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newText.trim();
    if (!text || !rep) return;
    void rep.mutate.createItem({
      id: crypto.randomUUID(),
      listId: list.id,
      text,
      sortKey: generateKeyBetween(items.length ? items[items.length - 1].sortKey : null, null),
    });
    setNewText("");
    addRef.current?.focus();
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id || !rep) return;
    const from = items.findIndex((i) => i.id === active.id);
    const to = items.findIndex((i) => i.id === over.id);
    const next = arrayMove(items, from, to);
    void rep.mutate.moveItem({
      id: String(active.id),
      sortKey: generateKeyBetween(next[to - 1]?.sortKey ?? null, next[to + 1]?.sortKey ?? null),
    });
  };

  const copyToMyLists = async () => {
    try {
      const res = await fetch(`/api/lists/${list.id}/copy`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      await rep?.pull();
      toast.success("Copied to your lists");
      router.push(`/list?id=${data.id}`);
    } catch (e) {
      toast.error(e instanceof TypeError ? "You're offline. Reconnect to copy lists." : (e as Error).message || "Couldn't copy the list.");
    }
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <div className="flex flex-col gap-3">
        <Link
          href={isOwner && list.folderId ? `/?folder=${list.folderId}` : "/"}
          className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="size-4" /> Lists
        </Link>

        <div className="flex items-start justify-between gap-3">
          {canEdit ? (
            <Input
              value={titleDraft ?? list.title}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              placeholder="Untitled list"
              autoFocus={isOwner && !list.title}
              maxLength={200}
              aria-label="List title"
              className="h-auto border-transparent px-0 py-1 text-2xl font-semibold tracking-tight shadow-none focus-visible:border-input focus-visible:px-3 md:text-2xl"
            />
          ) : (
            <h1 className="py-1 text-2xl font-semibold tracking-tight">{list.title || "Untitled list"}</h1>
          )}
          <div className="flex shrink-0 gap-1.5">
            <Button variant="outline" size="icon" aria-label="Share" onClick={() => setShareOpen(true)}>
              <Share2 />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label="More actions" />}>
                <MoreHorizontal />
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                {isOwner && (
                  <DropdownMenuItem onClick={() => setSettingsOpen(true)}>
                    <Settings2 /> Settings
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={copyToMyLists}>
                  <Copy /> Copy to my lists
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {isOwner ? (
                  <DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>
                    <Trash2 /> Delete list
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem variant="destructive" onClick={() => setLeaveOpen(true)}>
                    <LogOut /> Leave list
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <p className="flex items-center gap-3 text-xs text-muted-foreground">
          {list.isPrivate ? (
            <span className="flex items-center gap-1">
              <Lock className="size-3" /> Private
            </span>
          ) : (
            <span>Public</span>
          )}
          {!isOwner && <span>{canEdit ? "You can edit" : "View only"}</span>}
        </p>
        <ListMetrics
          showCheckboxes={list.showCheckboxes}
          showQuantity={list.showQuantity}
          totalItems={items.length}
          checkedItems={items.filter(i => i.checked).length}
          totalQuantity={items.reduce((sum, item) => sum + Number(item.quantity), 0)}
          checkedQuantity={items.filter(i => i.checked).reduce((sum, item) => sum + Number(item.quantity), 0)}
        />
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          {canEdit ? "No items yet. Add your first one below." : "This list is empty."}
        </p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
            <ul className="flex flex-col">
              {items.map((item) => (
                <SortableRow key={item.id} item={item} list={list} canEdit={canEdit} />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}

      {canEdit && (
        <form
          onSubmit={addItem}
          className="sticky bottom-0 -mx-4 flex gap-2 border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0"
        >
          <Input ref={addRef} value={newText} onChange={(e) => setNewText(e.target.value)} placeholder="Add an item" maxLength={2000} aria-label="New item" />
          <Button type="submit" size="icon" aria-label="Add item" disabled={!newText.trim()}>
            <Plus />
          </Button>
        </form>
      )}

      <ShareDialog list={list} open={shareOpen} onOpenChange={setShareOpen} />
      {isOwner && <ListSettingsDialog list={list} open={settingsOpen} onOpenChange={setSettingsOpen} />}
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this list?"
        description="This removes the list for you and everyone it's shared with."
        confirmLabel="Delete list"
        onConfirm={() => {
          void rep?.mutate.deleteList({ id: list.id });
          router.push(list.folderId ? `/?folder=${list.folderId}` : "/");
        }}
      />
      <ConfirmDialog
        open={leaveOpen}
        onOpenChange={setLeaveOpen}
        title="Leave this list?"
        description="It will disappear from your lists. The owner can add you again."
        confirmLabel="Leave list"
        onConfirm={() => {
          void rep?.mutate.removeMember({ listId: list.id, userId });
          router.push("/");
        }}
      />
    </div>
  );
}

function SortableRow({ item, list, canEdit }: { item: Item; list: List; canEdit: boolean }) {
  const { rep } = useReplicache();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled: !canEdit,
  });
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft === null) return;
    const text = draft.trim();
    if (!text) void rep?.mutate.deleteItem({ id: item.id });
    else if (text !== item.text) void rep?.mutate.updateItem({ id: item.id, text });
    setDraft(null);
  };

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("group relative flex items-start gap-2 border-b py-2", isDragging && "z-10 rounded-lg border-transparent bg-card shadow-md")}
    >
      {canEdit && (
        <button
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label="Drag to reorder"
          className="mt-0.5 flex size-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
        >
          <GripVertical className="size-4" />
        </button>
      )}
      {list.showCheckboxes && (
        <div className="flex h-8 items-center">
          <Checkbox
            checked={item.checked}
            disabled={!canEdit}
            onCheckedChange={(v) => rep?.mutate.updateItem({ id: item.id, checked: v })}
            aria-label={`Mark “${item.text}” as done`}
          />
        </div>
      )}
      {canEdit ? (
        <textarea
          rows={1}
          value={draft ?? item.text}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.preventDefault(), e.currentTarget.blur());
            if (e.key === "Escape") (setDraft(null), e.currentTarget.blur());
          }}
          maxLength={2000}
          aria-label="Item text"
          className={cn(
            "field-sizing-content min-h-8 min-w-0 flex-1 resize-none rounded-md bg-transparent px-2 py-1 text-base outline-none focus-visible:bg-accent md:text-sm",
            list.showCheckboxes && item.checked && "text-muted-foreground line-through",
          )}
        />
      ) : (
        <p className={cn("min-h-8 flex-1 px-2 py-1 text-sm break-words", list.showCheckboxes && item.checked && "text-muted-foreground line-through")}>{item.text}</p>
      )}
      {list.showQuantity && (
        <div className="flex h-8 items-center">
          <BaseUIInput
            defaultValue={item.quantity ? item.quantity : ""}
            type="number"
            className={"flex h-6 w-20 px-2 py-1 shrink-0 items-center justify-center rounded-md border border-input outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 data-[disabled]:opacity-50 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"}
            onValueChange={(v) => rep?.mutate.updateItem({ id: item.id, quantity: Number(v) })}
            checked={item.checked}
            disabled={!canEdit}
            aria-label="item quantity"
          />
        </div>
      )}
      {canEdit && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Delete item"
          className="text-muted-foreground md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
          onClick={() => rep?.mutate.deleteItem({ id: item.id })}
        >
          <X />
        </Button>
      )}
    </li>
  );
}
