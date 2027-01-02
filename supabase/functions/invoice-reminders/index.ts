import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { heavEmailAssets, htmlFromText, renderHeavEmail } from "../_shared/email-brand.ts";

const validMailbox = (value: unknown) => typeof value === "string" && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.trim());
import { assertWorkspaceEmailAllowed, applyEmailTemplate, loadEmailTemplate, logEmail } from "../_shared/email.ts";

const formatCHF = (rappen: number) => `CHF ${(Number(rappen || 0) / 100).toFixed(2).replace(".", ",")}`;

Deno.serve(async (request) => {
  if (request.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });
  const configuredSecret = Deno.env.get("INVOICE_REMINDER_CRON_SECRET");
  if (!configuredSecret || request.headers.get("x-invoice-reminder-secret") !== configuredSecret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const fromEmail = Deno.env.get("RESEND_FROM_EMAIL");
  if (!url || !serviceKey || !resendKey || !validMailbox(fromEmail)) {
    return Response.json({ error: "Reminder delivery is not configured." }, { status: 503 });
  }

  const service = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  try {
    const runDate = new Date().toISOString().slice(0, 10);
    const { error: overdueError } = await service.rpc("refresh_overdue_invoices", { p_run_date: runDate });
    if (overdueError) throw overdueError;
    const { data: reminders, error: claimError } = await service.rpc("claim_invoice_reminders", { p_run_date: runDate });
    if (claimError) throw claimError;
    const claimedReminders = (reminders || []) as Array<Record<string, any>>;
    const invoiceIds = claimedReminders.map((reminder) => reminder.invoice_id).filter(Boolean);
    const { data: invoiceRows, error: invoiceLookupError } = invoiceIds.length
      ? await service.from("invoices").select("id, customer_id, project_id, customers!inner(deleted_at), projects(deleted_at)").in("id", invoiceIds).is("deleted_at", null).is("customers.deleted_at", null)
      : { data: [], error: null };
    if (invoiceLookupError) throw invoiceLookupError;
    const customerByInvoice = new Map((invoiceRows || []).map((invoice) => [invoice.id, invoice.customer_id]));
    let sent = 0;
    let failed = 0;
    for (const reminder of claimedReminders) {
      const activeInvoice = (invoiceRows || []).find((invoice) => invoice.id === reminder.invoice_id);
      const project=Array.isArray(activeInvoice?.projects)?activeInvoice.projects[0]:activeInvoice?.projects;
      if (!activeInvoice || project?.deleted_at) {
        await service.rpc("complete_invoice_reminder", { p_reminder_id: reminder.reminder_id, p_success: false, p_error: "Record is in trash" });
        continue;
      }
      try {
        await assertWorkspaceEmailAllowed(service, reminder.workspace_id);
      } catch {
        failed += 1;
        await service.rpc("complete_invoice_reminder", { p_reminder_id: reminder.reminder_id, p_success: false, p_error: "Workspace email delivery disabled" });
        continue;
      }
      const recipient = String(reminder.recipient_email || "").trim().toLowerCase();
      if (!validMailbox(recipient)) {
        failed += 1;
        await service.rpc("complete_invoice_reminder", { p_reminder_id: reminder.reminder_id, p_success: false, p_error: "Invalid recipient email" });
        continue;
      }
      const firstName = String(reminder.recipient_first_name || "").trim() || "Guten Tag";
      const template = await loadEmailTemplate(service, reminder.owner_id, "invoice_reminder", {
        subject_template: "Zahlungserinnerung · Rechnung {{invoice_number}}",
        text_template: "Hallo {{first_name}}\n\nfreundliche Erinnerung: Die Rechnung {{invoice_number}} über {{amount}} ist am {{due_date}} fällig.\n\nBitte beachte die Zahlungsangaben auf der Rechnung.\n\nFreundliche Grüsse\n{{company_name}}",
      }, reminder.workspace_id);
      const values = { first_name: firstName, invoice_number: reminder.invoice_number, amount: formatCHF(reminder.total_rappen), due_date: reminder.due_date, company_name: reminder.company_name || "HEAV" };
      const subject = applyEmailTemplate(template.subject_template, values);
      const text = applyEmailTemplate(template.text_template, values);
      const html = renderHeavEmail(htmlFromText(text));
      try {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json", "Idempotency-Key": reminder.idempotency_key },
          body: JSON.stringify({ from: fromEmail, to: [recipient], reply_to: reminder.sender_email, subject, text, html, attachments:heavEmailAssets }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(String(payload.message || "Reminder email failed"));
        await service.rpc("complete_invoice_reminder", { p_reminder_id: reminder.reminder_id, p_success: true, p_provider_id: payload.id || null });
        await logEmail(service, { workspace_id: reminder.workspace_id, owner_id: reminder.owner_id, template_key: "invoice_reminder", status: "sent", recipient_email: recipient, recipient_name: firstName, customer_id: customerByInvoice.get(reminder.invoice_id) || null, invoice_id: reminder.invoice_id, subject, text_body: text, provider_id: payload.id || null, idempotency_key: reminder.idempotency_key });
        sent += 1;
      } catch (error) {
        await logEmail(service, { workspace_id: reminder.workspace_id, owner_id: reminder.owner_id, template_key: "invoice_reminder", status: "failed", recipient_email: recipient, recipient_name: firstName, customer_id: customerByInvoice.get(reminder.invoice_id) || null, invoice_id: reminder.invoice_id, subject, text_body: text, error_message: error instanceof Error ? error.message : "Reminder email failed", idempotency_key: reminder.idempotency_key });
        await service.rpc("complete_invoice_reminder", { p_reminder_id: reminder.reminder_id, p_success: false, p_error: error instanceof Error ? error.message : "Invoice reminder failed" });
        failed += 1;
      }
    }
    return Response.json({ ok: true, claimed: (reminders || []).length, sent, failed });
  } catch (error) {
    console.error("invoice reminder run failed", error);
    return Response.json({ error: error instanceof Error ? error.message : "Reminder run failed" }, { status: 400 });
  }
});
