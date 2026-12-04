import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ReplicacheProvider } from "@/components/replicache-provider";
import { WarmCache } from "@/components/service-worker";
import { getUser } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  if (!user) redirect("/login");
  return (
    <ReplicacheProvider userId={user.id}>
      <AppShell>{children}</AppShell>
      <WarmCache />
    </ReplicacheProvider>
  );
}
