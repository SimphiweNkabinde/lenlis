import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { appUrl, sendMagicLink } from "@/lib/server/email";

const body = z.object({ email: z.email().max(320), next: z.string().optional() });

export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter a valid email address." }, { status: 400 });

  const { email, next } = parsed.data;
  const origin = appUrl(new URL(req.url).origin);
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  // Generate the link ourselves so the email goes out through Resend (with our template).
  const { data, error } = await createAdminClient().auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.properties?.hashed_token) {
    console.error("generateLink failed", error);
    return Response.json({ error: "Couldn't create a sign-in link. Try again." }, { status: 500 });
  }
  const link = `${origin}/auth/confirm?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=magiclink&next=${encodeURIComponent(safeNext)}`;

  try {
    await sendMagicLink(email, link);
  } catch (e) {
    console.error("sendMagicLink failed", e);
    return Response.json({ error: "Couldn't send the email. Try again." }, { status: 500 });
  }
  return Response.json({ ok: true });
}
