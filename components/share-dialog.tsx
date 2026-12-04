"use client";

import { useState } from "react";
import { Check, Copy, UserMinus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useReplicache } from "@/components/replicache-provider";
import { useInvites, useMembers } from "@/lib/replicache/hooks";
import type { List, Permission } from "@/lib/types";

export function ShareDialog({ list, open, onOpenChange }: { list: List; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { rep, userId } = useReplicache();
  const members = useMembers(list.id) ?? [];
  const invites = useInvites(list.id) ?? [];
  const isOwner = list.myRole === "owner";

  const [email, setEmail] = useState("");
  const [permission, setPermission] = useState<Permission>("edit");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const link = typeof window === "undefined" ? "" : `${window.location.origin}/l/${list.id}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy the link.");
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/lists/${list.id}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, permission }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't add that person.");
      toast.success(data.status === "added" ? "Person added" : "Invite sent");
      setEmail("");
      void rep?.pull();
    } catch (err) {
      toast.error(err instanceof TypeError ? "You're offline. Reconnect to add people." : (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share list</DialogTitle>
          <DialogDescription>
            {list.isPrivate
              ? "This list is private. Only people added below can open the link."
              : "This list is public. Anyone with the link can view and copy it."}
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-2">
          <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="List link" />
          <Button variant="outline" onClick={copyLink} className="shrink-0">
            {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
          </Button>
        </div>

        {isOwner && (
          <form onSubmit={add} className="flex flex-col gap-2 sm:flex-row">
            <Input type="email" placeholder="Add people by email" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email" required />
            <div className="flex gap-2">
              <div className="w-28 shrink-0">
                <Select value={permission} onChange={(e) => setPermission(e.target.value as Permission)} aria-label="Permission">
                  <option value="edit">Can edit</option>
                  <option value="read">Can view</option>
                </Select>
              </div>
              <Button type="submit" disabled={busy}>
                Add
              </Button>
            </div>
          </form>
        )}

        <ul className="flex flex-col gap-1">
          {members.map((m) => (
            <li key={m.userId} className="flex items-center gap-2 py-1.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {m.name || m.email}
                  {m.userId === userId && <span className="font-normal text-muted-foreground"> (you)</span>}
                </p>
                {m.email && <p className="truncate text-xs text-muted-foreground">{m.email}</p>}
              </div>
              {m.permission === "owner" ? (
                <span className="text-xs text-muted-foreground">Owner</span>
              ) : isOwner ? (
                <>
                  <div className="w-28">
                    <Select
                      value={m.permission}
                      onChange={(e) => rep?.mutate.setMemberPermission({ listId: list.id, userId: m.userId, permission: e.target.value as Permission })}
                      aria-label={`Permission for ${m.name}`}
                    >
                      <option value="edit">Can edit</option>
                      <option value="read">Can view</option>
                    </Select>
                  </div>
                  <Button variant="ghost" size="icon-sm" aria-label={`Remove ${m.name}`} onClick={() => rep?.mutate.removeMember({ listId: list.id, userId: m.userId })}>
                    <UserMinus />
                  </Button>
                </>
              ) : (
                <span className="text-xs text-muted-foreground">{m.permission === "edit" ? "Can edit" : "Can view"}</span>
              )}
            </li>
          ))}
          {isOwner &&
            invites.map((i) => (
              <li key={i.email} className="flex items-center gap-2 py-1.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{i.email}</p>
                  <p className="text-xs text-muted-foreground">Invited · {i.permission === "edit" ? "can edit" : "can view"}</p>
                </div>
                <Button variant="ghost" size="icon-sm" aria-label={`Cancel invite for ${i.email}`} onClick={() => rep?.mutate.removeInvite({ listId: list.id, email: i.email })}>
                  <X />
                </Button>
              </li>
            ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
