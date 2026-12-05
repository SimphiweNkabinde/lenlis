import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Lock } from "lucide-react";
import { z } from "zod";
import { buttonVariants } from "@/components/ui/button";
import { sql } from "@/lib/server/db";
import { getUser } from "@/lib/supabase/server";
import { CopyListButton } from "./copy-button";
import { cn } from "@/lib/utils";
import ListMetrics from "@/components/list-metrics";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return { title: "List" };
  const [l] = await sql`select title from lists where id = ${id} and not deleted and not is_private`;
  return { title: l?.title || "Shared list" };
}

/** Public, read-only view of a shared list. Owners and collaborators are sent to the full offline-capable editor. */
export default async function SharedListPage({ params }: Props) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getUser();
  const [list] = await sql`
    select l.id, l.title, l.is_private, l.show_checkboxes, l.show_quantity, l.owner_id, p.name as owner_name,
      ${user ? sql`l.owner_id = ${user.id} or exists (select 1 from list_members m where m.list_id = l.id and m.user_id = ${user.id} and not m.deleted)` : sql`false`} as has_access
    from lists l join profiles p on p.id = l.owner_id
    where l.id = ${id} and not l.deleted`;
  if (!list) notFound();
  if (list.has_access) redirect(`/list?id=${id}`);

  const header = (
    <header className="flex items-center justify-between py-2">
      <Link href="/" className="font-semibold">Lenlis</Link>
      {!user && <Link href={`/login?next=/l/${id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Sign in</Link>}
    </header>
  );

  if (list.is_private) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-10 px-4 py-4">
        {header}
        <div className="flex flex-col items-start gap-3">
          <Lock className="size-5 text-muted-foreground" />
          <h1 className="text-xl font-semibold">This list is private</h1>
          <p className="text-sm text-muted-foreground">
            {user ? "Ask the owner to add you as a collaborator." : "Sign in with the email address the owner shared it with."}
          </p>
        </div>
      </main>
    );
  }

  const items = await sql`select id, text, checked, quantity from items where list_id = ${id} and not deleted order by sort_key collate "C", id`;

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-4 py-4">
      {header}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{list.title || "Untitled list"}</h1>
        <p className="text-sm text-muted-foreground">Shared by {list.owner_name}</p>
      </div>
      <CopyListButton listId={id} signedIn={!!user} />
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">This list is empty.</p>
      ) : (
        <>
          <ListMetrics
            showCheckboxes={list.show_checkboxes}
            showQuantity={list.show_quantity}
            totalItems={items.length}
            checkedItems={items.filter(i => i.checked).length}
            totalQuantity={items.reduce((sum, item) => sum + Number(item.quantity), 0)}
            checkedQuantity={items.filter(i => i.checked).reduce((sum, item) => sum + Number(item.quantity), 0)}

          />
          <ul className="flex flex-col">
            {items.map((i) => (
              <li key={i.id} className="flex items-start gap-3 border-b py-2.5 text-sm">
                {list.show_checkboxes && (
                  <span aria-hidden className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border ${i.checked ? "border-primary bg-primary text-primary-foreground" : "border-input"}`}>
                    {i.checked && <svg viewBox="0 0 12 12" className="size-3"><path d="M2.5 6.5l2.2 2.2L9.5 3.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                  </span>
                )}
                <span className={cn(list.show_checkboxes && i.checked ? "text-muted-foreground line-through" : "", " flex-auto")}>{i.text}</span>
                {list.show_quantity && (
                  <span className={list.show_checkboxes && i.checked ? "text-muted-foreground line-through" : ""}>{i.quantity}</span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
