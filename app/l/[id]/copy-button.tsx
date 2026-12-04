"use client";

import Link from "next/link";
import { useState } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";

export function CopyListButton({ listId, signedIn }: { listId: string; signedIn: boolean }) {
  const [busy, setBusy] = useState(false);

  if (!signedIn) {
    return (
      <Link href={`/login?next=/l/${listId}`} className={buttonVariants({ className: "w-fit" })}>
        <Copy /> Sign in to copy to your lists
      </Link>
    );
  }

  const copy = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/lists/${listId}/copy`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success("Copied to your lists");
      window.location.href = `/list?id=${data.id}`;
    } catch (e) {
      toast.error(e instanceof TypeError ? "You're offline. Reconnect to copy this list." : (e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Button className="w-fit" onClick={copy} disabled={busy}>
      <Copy /> Copy to my lists
    </Button>
  );
}
