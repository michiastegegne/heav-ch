import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { assertWorkspaceEmailAllowed, logEmail } from "../_shared/email.ts";

const allowedOrigins = new Set([
  "https://heav.ch",
  "https://www.heav.ch",
  "http://127.0.0.1:4179",
  "http://localhost:4179",
]);
const corsHeaders = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const genericReply = { ok: true, message: "Wenn dein Zugang freigeschaltet ist, erhältst du eine E-Mail." };
const validMailbox = (value: unknown) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char]!));
function safeClientReturnPath(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return "/client/";
  try {
    const target = new URL(value, "https://heav.ch");
    if (target.origin !== "https://heav.ch" || target.pathname !== "/client/") return "/client/";
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return "/client/";
  }
}

function reply(payload: Record<string, unknown>, status: number, headers: Record<string, string>) {
  return Response.json(payload, { status, headers });
}

function brandedEmail(actionLink: string) {
  const safeLink = escapeHtml(actionLink);
  const text = `Hallo\n\nHier ist dein sicherer Link für den Zugang zu HEAV. Er ist einmalig verwendbar.\n\nZum Kundenportal: ${actionLink}\n\nFalls du diesen Link nicht angefordert hast, kannst du diese E-Mail ignorieren.\n\nLiebe Grüsse\nHEAV`;
  const html = `<!doctype html><html lang="de"><body style="margin:0;padding:0;background:#eeeae0;color:#090a08;font-family:Arial,Helvetica,sans-serif"><div style="display:none;max-height:0;overflow:hidden;opacity:0">Dein sicherer Zugang zum HEAV Kundenportal.</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eeeae0;padding:32px 12px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#fffdf8"><tr><td style="padding:23px 28px;background:#090a08;color:#fffdf8;font-size:25px;font-weight:700;letter-spacing:-1px">HEAV</td></tr><tr><td style="padding:34px 28px"><p style="margin:0 0 20px;line-height:1.6">Hallo</p><p style="margin:0 0 20px;line-height:1.6">Hier ist dein sicherer Link für den Zugang zum HEAV Kundenportal. Du kannst dich damit direkt anmelden; du musst deine E-Mail-Adresse nicht nochmals eingeben.</p><p style="margin:28px 0"><a href="${safeLink}" style="display:inline-block;padding:14px 20px;background:#e8e4dc;color:#090a08;text-decoration:none;font-weight:700">Kundenportal öffnen&nbsp; →</a></p><p style="margin:0 0 16px;color:#65665f;font-size:13px;line-height:1.6">Der Link ist einmalig verwendbar. Falls du ihn nicht angefordert hast, kannst du diese E-Mail ignorieren.</p><p style="margin:24px 0 0;line-height:1.6">Liebe Grüsse<br><strong>HEAV</strong></p></td></tr><tr><td style="padding:16px 28px;border-top:1px solid #e8e4dc;color:#77776f;font-size:11px">HEAV · Sicherer Kundenbereich</td></tr></table></td></tr></table></body></html>`;
  return { text, html };
}

async function findAuthUserByEmail(service: any, email: string) {
  for (let page = 1; page <= 100; page += 1) {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const users = data?.users || [];
    const match = users.find((user: any) => (user.email || "").trim().toLowerCase() === email);
    if (match) return match;
    if (users.length < 1000) return null;
  }
  throw new Error("Auth user search exceeded pagination limit.");
}

Deno.serve(async (request) => {
  const origin = request.headers.get("origin") || "";
  const headers = {
    ...corsHeaders,
    "Access-Control-Allow-Origin": allowedOrigins.has(origin) ? origin : "https://heav.ch",
    Vary: "Origin",
  };
  if (request.method === "OPTIONS") return new Response("ok", { headers });
  if (request.method !== "POST") return reply({ error: "Method not allowed" }, 405, headers);
  if (origin && !allowedOrigins.has(origin)) return reply({ error: "Origin not allowed" }, 403, headers);

  try {
    const { email: rawEmail, next: rawNext } = await request.json();
    const email = String(rawEmail || "").trim().toLowerCase();
    const next = safeClientReturnPath(rawNext);
    if (!validMailbox(email) || email.length > 254) return reply({ error: "Bitte gib eine gültige E-Mail-Adresse ein." }, 400, headers);

    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const resendKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL");
    if (!url || !serviceKey || !resendKey || !validMailbox(fromEmail)) {
      return reply({ error: "Der HEAV-Mailversand ist gerade nicht verfügbar." }, 503, headers);
    }
    const service = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const cooldownSince = new Date(Date.now() - 60_000).toISOString();
    const clientIp = request.headers.get("cf-connecting-ip") || "";
    const ipDigest = clientIp
      ? await crypto.subtle.digest("SHA-256", new TextEncoder().encode(clientIp))
      : null;
    const ipRateKey = ipDigest
      ? `portal-login-ip:${Array.from(new Uint8Array(ipDigest), (byte) => byte.toString(16).padStart(2, "0")).join("")}`
      : null;
    if (ipRateKey) {
      const { data: recentFromIp, error: ipLimitError } = await service.from("email_delivery_logs")
        .select("id")
        .eq("template_key", "portal_login")
        .eq("idempotency_key", ipRateKey)
        .gte("created_at", cooldownSince)
        .limit(3);
      if (ipLimitError) throw ipLimitError;
      if ((recentFromIp || []).length >= 3) return reply(genericReply, 200, headers);
    }
    const user = await findAuthUserByEmail(service, email);
    if (!user) return reply(genericReply, 200, headers);

    const [{ data: memberships, error: membershipError }, { data: ownerWorkspaces, error: ownerError }] = await Promise.all([
      service.from("customer_portal_memberships")
        .select("owner_id,workspace_id")
        .eq("user_id", user.id)
        .eq("status", "active")
        .limit(20),
      service.from("workspaces")
        .select("owner_id,id")
        .eq("owner_id", user.id)
        .eq("status", "active")
        .limit(1),
    ]);
    if (membershipError || ownerError) throw membershipError || ownerError;
    const workspaceId = memberships?.[0]?.workspace_id || ownerWorkspaces?.[0]?.id;
    const ownerId = memberships?.[0]?.owner_id || ownerWorkspaces?.[0]?.owner_id;
    if (!workspaceId || !ownerId) return reply(genericReply, 200, headers);
    await assertWorkspaceEmailAllowed(service, workspaceId);

    // A per-address cooldown limits accidental duplicate delivery and abuse.
    const { data: recentMail, error: recentMailError } = await service.from("email_delivery_logs")
      .select("id")
      .eq("template_key", "portal_login")
      .eq("recipient_email", email)
      .eq("status", "sent")
      .gte("created_at", cooldownSince)
      .limit(1);
    if (recentMailError) throw recentMailError;
    if (recentMail?.length) return reply(genericReply, 200, headers);

    const { data: linkData, error: linkError } = await service.auth.admin.generateLink({
      type: "magiclink",
      email,
      options: { redirectTo: `https://heav.ch/login/?next=${encodeURIComponent(next)}` },
    });
    const actionLink = linkData?.properties?.action_link;
    if (linkError || !actionLink) throw linkError || new Error("Login link could not be created.");

    const subject = "Dein sicherer Zugang zum HEAV Kundenportal";
    const { text, html } = brandedEmail(actionLink);
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ from: fromEmail, to: [email], subject, text, html }),
    });
    const providerResult = await response.json().catch(() => ({}));
    await logEmail(service, {
      owner_id: ownerId,
      template_key: "portal_login",
      status: response.ok ? "sent" : "failed",
      recipient_email: email,
      recipient_name: "Kundenportal",
      subject,
      text_body: "Ein sicherer HEAV-Anmeldelink wurde erstellt und versendet.",
      provider_id: response.ok ? providerResult.id || null : null,
      error_message: response.ok ? null : String(providerResult.message || "E-Mail konnte nicht gesendet werden."),
      idempotency_key: ipRateKey,
    });
    if (!response.ok) {
      console.error("HEAV login email provider rejected request", response.status);
      return reply(genericReply, 200, headers);
    }
    return reply(genericReply, 200, headers);
  } catch (error) {
    console.error("portal login link failed", error);
    return reply(genericReply, 200, headers);
  }
});
