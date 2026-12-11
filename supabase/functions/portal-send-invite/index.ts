import { assertWorkspaceEmailAllowed } from "../_shared/email.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.4";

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
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function reply(payload: Record<string, unknown>, status: number, headers: Record<string, string>) {
  return Response.json(payload, { status, headers });
}

async function findAuthUserByEmail(service: any, email: string) {
  const normalizedEmail = email.trim().toLowerCase();
  for (let page = 1; page <= 100; page += 1) {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const users = data?.users || [];
    const match = users.find((user: any) => (user.email || "").trim().toLowerCase() === normalizedEmail);
    if (match) return match;
    if (users.length < 1000) return null;
  }
  throw new Error("Auth user search exceeded pagination limit.");
}

async function activateExistingPortalAccount(service: any, membership: {
  ownerId: string;
  workspaceId: string;
  customerId: string;
  departmentId: string;
  userId: string;
}) {
  const { data: existing, error: lookupError } = await service
    .from("customer_portal_memberships")
    .select("id,status")
    .eq("workspace_id", membership.workspaceId)
    .eq("customer_id", membership.customerId)
    .eq("department_id", membership.departmentId)
    .eq("user_id", membership.userId)
    .limit(1)
    .maybeSingle();
  if (lookupError) throw lookupError;

  if (existing) {
    const { error } = await service
      .from("customer_portal_memberships")
      .update({ status: "active", revoked_at: null, accepted_at: new Date().toISOString() })
      .eq("id", existing.id);
    if (error) throw error;
    return;
  }

  const { error } = await service.from("customer_portal_memberships").insert({
    owner_id: membership.ownerId,
    workspace_id: membership.workspaceId,
    customer_id: membership.customerId,
    department_id: membership.departmentId,
    user_id: membership.userId,
    role: "client",
    status: "active",
    accepted_at: new Date().toISOString(),
  });
  if (error) throw error;
}

async function sendPortalEmail(email: string, actionLink: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("RESEND_FROM_EMAIL");
  if (!key || !from) throw new Error("HEAV email sender is not configured.");
  const safeLink = actionLink.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!));
  const text = `Hallo

Dein Zugang zum HEAV Kundenportal ist bereit. Über den Button meldest du dich direkt an; du musst deine E-Mail-Adresse nicht nochmals eingeben.

Kundenportal öffnen:
${actionLink}

Der Link ist einmalig verwendbar. Falls du diese Einladung nicht erwartet hast, kannst du die E-Mail ignorieren.

Liebe Grüsse
HEAV`;
  const html = `<!doctype html><html lang="de"><body style="margin:0;padding:0;background:#eeeae0;color:#090a08;font-family:Arial,Helvetica,sans-serif"><div style="display:none;max-height:0;overflow:hidden;opacity:0">Dein sicherer Zugang zum HEAV Kundenportal.</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eeeae0;padding:32px 12px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#fffdf8"><tr><td style="padding:23px 28px;background:#090a08;color:#fffdf8;font-size:25px;font-weight:700;letter-spacing:-1px">HEAV</td></tr><tr><td style="padding:34px 28px"><p style="margin:0 0 20px;line-height:1.6">Hallo</p><p style="margin:0 0 20px;line-height:1.6">Dein Zugang zum HEAV Kundenportal ist bereit. Über den Button meldest du dich direkt an; du musst deine E-Mail-Adresse nicht nochmals eingeben.</p><p style="margin:28px 0"><a href="${safeLink}" style="display:inline-block;padding:14px 20px;background:#e8e4dc;color:#090a08;text-decoration:none;font-weight:700">Kundenportal öffnen&nbsp; →</a></p><p style="margin:0 0 16px;color:#65665f;font-size:13px;line-height:1.6">Der Link ist einmalig verwendbar. Falls du diese Einladung nicht erwartet hast, kannst du die E-Mail ignorieren.</p><p style="margin:24px 0 0;line-height:1.6">Liebe Grüsse<br><strong>HEAV</strong></p></td></tr><tr><td style="padding:16px 28px;border-top:1px solid #e8e4dc;color:#77776f;font-size:11px">HEAV · Sicherer Kundenbereich</td></tr></table></td></tr></table></body></html>`;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ from, to: [email], subject: "Dein Zugang zum HEAV Kundenportal", text, html }),
  });
  if (!response.ok) {
    console.error("portal email provider rejected request", response.status);
    throw new Error("Portal email could not be sent.");
  }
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
    const authorization = request.headers.get("authorization") || "";
    if (!authorization.startsWith("Bearer ")) {
      return reply({ error: "Authentication required" }, 401, headers);
    }

    const { customerId, departmentId } = await request.json();
    if (typeof customerId !== "string" || !uuidPattern.test(customerId)) {
      return reply({ error: "Invalid customer" }, 400, headers);
    }
    if (departmentId != null && (typeof departmentId !== "string" || !uuidPattern.test(departmentId))) {
      return reply({ error: "Invalid department" }, 400, headers);
    }

    const url = Deno.env.get("SUPABASE_URL")!;
    const publishableKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const caller = createClient(url, publishableKey, {
      global: { headers: { Authorization: authorization } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const service = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: actorId, error: actorError } = await caller.rpc("current_app_user_id");
    if (actorError || !actorId) {
      return reply({ error: "Authentication required" }, 401, headers);
    }

    const { data: customer, error: customerError } = await service
      .from("customers")
      .select("id,workspace_id,owner_id,email")
      .eq("id", customerId)
      .maybeSingle();
    if (customerError) throw customerError;
    if (!customer) return reply({ error: "Customer not found" }, 404, headers);

    const { data: adminAllowed, error: adminError } = await caller.rpc("is_workspace_member", {
      p_workspace_id: customer.workspace_id,
      p_required: "admin",
    });
    if (adminError || adminAllowed !== true) {
      return reply({ error: "Business-Admin-Zugriff erforderlich." }, 403, headers);
    }

    await assertWorkspaceEmailAllowed(service, customer.workspace_id);

    const departmentQuery = service
      .from("customer_departments")
      .select("id,customer_id,workspace_id,owner_id,contact_email")
      .eq("customer_id", customer.id)
      .eq("workspace_id", customer.workspace_id)
      .eq("active", true);

    const { data: department, error: departmentError } = departmentId
      ? await departmentQuery.eq("id", departmentId).maybeSingle()
      : await departmentQuery.eq("is_default", true).maybeSingle();

    if (departmentError) throw departmentError;
    if (!department) return reply({ error: "Department not found" }, 404, headers);

    const email = (department.contact_email || customer.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return reply({ error: "No valid department e-mail configured" }, 400, headers);
    }

    // Existing Auth accounts cannot receive a second invitation. Link the
    // selected customer portal to that confirmed account instead.
    const existingAuthUser = await findAuthUserByEmail(service, email);
    if (existingAuthUser) {
      const { data: loginLink, error: linkError } = await service.auth.admin.generateLink({
        type: "magiclink", email, options: { redirectTo: "https://heav.ch/login/" },
      });
      if (linkError || !loginLink?.properties?.action_link) throw linkError || new Error("Login link could not be created.");
      await activateExistingPortalAccount(service, {
        ownerId: customer.owner_id,
        workspaceId: customer.workspace_id,
        customerId: customer.id,
        departmentId: department.id,
        userId: existingAuthUser.id,
      });
      await sendPortalEmail(email, loginLink.properties.action_link);
      return reply({
        ok: true,
        email,
        emailSent: true,
        existingAccount: true,
        accessGranted: true,
      }, 200, headers);
    }

    const { error: previousInviteError } = await service
      .from("customer_portal_invites")
      .update({ revoked_at: new Date().toISOString() })
      .eq("workspace_id", customer.workspace_id)
      .eq("customer_id", customer.id)
      .eq("department_id", department.id)
      .eq("email", email)
      .is("accepted_at", null)
      .is("revoked_at", null);
    if (previousInviteError) throw previousInviteError;

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: allowlist, error: allowlistError } = await service
      .from("customer_portal_invites")
      .insert({
        workspace_id: customer.workspace_id,
        owner_id: customer.owner_id,
        customer_id: customer.id,
        department_id: department.id,
        email,
        expires_at: expiresAt,
      })
      .select("id")
      .single();
    if (allowlistError) throw allowlistError;

    const { data: invitation, error: invitationError } = await service.auth.admin.generateLink({
      type: "invite", email, options: { redirectTo: "https://heav.ch/login/" },
    });
    if (invitationError || !invitation.user) {
      await service
        .from("customer_portal_invites")
        .update({ revoked_at: new Date().toISOString() })
        .eq("id", allowlist.id);
      return reply({
        error: "Portal invitation could not be created.",
      }, 400, headers);
    }

    const { error: membershipError } = await service
      .from("customer_portal_memberships")
      .insert({
        workspace_id: customer.workspace_id,
        owner_id: customer.owner_id,
        customer_id: customer.id,
        department_id: department.id,
        user_id: invitation.user.id,
        role: "client",
        status: "active",
      });
    if (membershipError) {
      await Promise.all([
        service.from("customer_portal_invites")
          .update({ revoked_at: new Date().toISOString() })
          .eq("id", allowlist.id),
        service.auth.admin.deleteUser(invitation.user.id),
      ]);
      throw membershipError;
    }

    try {
      if (!invitation.properties?.action_link) throw new Error("Invite link missing.");
      await sendPortalEmail(email, invitation.properties.action_link);
    } catch (mailError) {
      await Promise.all([
        service.from("customer_portal_memberships")
          .delete()
          .eq("workspace_id", customer.workspace_id)
          .eq("customer_id", customer.id)
          .eq("department_id", department.id)
          .eq("user_id", invitation.user.id),
        service.from("customer_portal_invites")
          .update({ revoked_at: new Date().toISOString() })
          .eq("id", allowlist.id),
        service.auth.admin.deleteUser(invitation.user.id),
      ]);
      throw mailError;
    }
    await service
      .from("customer_portal_invites")
      .update({ accepted_at: new Date().toISOString() })
      .eq("id", allowlist.id);

    return reply({ ok: true, email }, 200, headers);
  } catch (error) {
    console.error("portal invitation failed", error);
    return reply({ error: "Invitation could not be created." }, 400, headers);
  }
});
