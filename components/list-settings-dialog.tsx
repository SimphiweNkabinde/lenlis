"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useReplicache } from "@/components/replicache-provider";
import type { List } from "@/lib/types";

export function ListSettingsDialog({ list, open, onOpenChange }: { list: List; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { rep } = useReplicache();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>List settings</DialogTitle>
          <DialogDescription>Only you, as the owner, can change these.</DialogDescription>
        </DialogHeader>
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="block text-sm font-medium">Private</span>
            <span className="block text-sm text-muted-foreground">Only you and people you add can open this list.</span>
          </span>
          <Switch checked={list.isPrivate} onCheckedChange={(v) => rep?.mutate.updateList({ id: list.id, isPrivate: v })} />
        </label>
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="block text-sm font-medium">Checkboxes</span>
            <span className="block text-sm text-muted-foreground">Show a checkbox next to each item.</span>
          </span>
          <Switch checked={list.showCheckboxes} onCheckedChange={(v) => rep?.mutate.updateList({ id: list.id, showCheckboxes: v })} />
        </label>
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="block text-sm font-medium">Quantities</span>
            <span className="block text-sm text-muted-foreground">Show a quantity input next to each item.</span>
          </span>
          <Switch checked={list.showQuantity} onCheckedChange={(v) => rep?.mutate.updateList({ id: list.id, showQuantity: v })} />
        </label>
      </DialogContent>
    </Dialog>
  );
}
