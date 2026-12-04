import { Resend } from "resend";

const FROM = process.env.EMAIL_FROM ?? "Lenlis <onboarding@resend.dev>";

export const appUrl = (fallback?: string) => process.env.NEXT_PUBLIC_APP_URL ?? fallback ?? "http://localhost:3000";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

async function send(to: string, subject: string, html: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    // Dev fallback: no Resend key, print the email so you can click the link.
    console.log(`\n--- email to ${to} ---\n${subject}\n${text}\n---------------------------\n`);
    return;
  }
  const { error } = await new Resend(key).emails.send({ from: FROM, to, subject, html, text });
  if (error) throw new Error(error.message);
}

const shell = (body: string) => `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#171717">
  ${body}
  <p style="color:#737373;font-size:12px;margin-top:32px">Lenlis</p>
</div>`;

const button = (href: string, label: string) =>
  `<p><a href="${esc(href)}" style="display:inline-block;background:#171717;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:14px">${esc(label)}</a></p>`;

export function sendMagicLink(to: string, link: string) {
  return send(
    to,
    "Your Lenlis sign-in link",
    shell(`<h2 style="margin:0 0 12px">Sign in to Lenlis</h2><p>Use the button below to sign in. The link works once and expires soon.</p>${button(link, "Sign in")}<p style="color:#737373;font-size:13px">If you didn't ask for this, you can ignore this email.</p>`),
    `Sign in to Lenlis: ${link}\n\nIf you didn't ask for this, ignore this email.`,
  );
}

export function sendLenlisd(opts: { to: string; inviter: string; listTitle: string; link: string; permission: "read" | "edit"; newUser: boolean }) {
  const { to, inviter, listTitle, link, permission, newUser } = opts;
  const title = listTitle || "Untitled list";
  const can = permission === "edit" ? "view and edit" : "view";
  return send(
    to,
    `${inviter} shared "${title}" with you`,
    shell(`<h2 style="margin:0 0 12px">${esc(inviter)} shared a list with you</h2><p>You can ${can} <strong>${esc(title)}</strong>.${newUser ? " Sign in with this email address to get access." : ""}</p>${button(link, "Open list")}`),
    `${inviter} shared "${title}" with you. You can ${can} it: ${link}${newUser ? "\nSign in with this email address to get access." : ""}`,
  );
}
