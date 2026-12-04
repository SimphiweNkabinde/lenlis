"use client";

import { useState } from "react";
import { dropAllDatabases } from "replicache";
import { ChevronLeft, LogOut } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useReplicache } from "@/components/replicache-provider";
import { useProfile } from "@/lib/replicache/hooks";
import { createClient } from "@/lib/supabase/client";

export function SettingsView() {
  const { rep } = useReplicache();
  const profile = useProfile();
  const [draft, setDraft] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  if (!profile) return <p className="text-sm text-muted-foreground">Loading…</p>;

  const name = draft ?? profile.name;
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = name.trim();
    if (!next || next === profile.name) return setDraft(null);
    await rep?.mutate.updateProfile({ name: next });
    setDraft(null);
    toast.success("Name updated");
  };

  const signOut = async () => {
    setSigningOut(true);
    await createClient().auth.signOut();
    // Remove this user's offline data and cached pages from the device.
    navigator.serviceWorker?.controller?.postMessage({ type: "CLEAR" });
    await rep?.close();
    await dropAllDatabases().catch(() => undefined);
    window.location.href = "/login";
  };

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link href="/" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-4" /> Lists
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Profile</h1>
      </div>

      <form onSubmit={save} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="name">Name</Label>
          <Input id="name" value={name} onChange={(e) => setDraft(e.target.value)} maxLength={80} />
          <p className="text-xs text-muted-foreground">Shown to people you share lists with.</p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" value={profile.email} readOnly disabled />
        </div>
        <Button type="submit" className="w-fit" disabled={!name.trim() || name.trim() === profile.name}>
          Save name
        </Button>
      </form>

      <div className="border-t pt-6">
        <Button variant="outline" onClick={signOut} disabled={signingOut}>
          <LogOut /> Sign out
        </Button>
      </div>
    </div>
  );
}
