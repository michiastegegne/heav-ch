import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Portal-Einladungen sind workspace-autorisiert, versenden eine HEAV-Mail und erzeugen eine Mitgliedschaft", async () => {
  const source = await readFile(new URL("../supabase/functions/portal-send-invite/index.ts", import.meta.url), "utf8");
  assert.match(source, /Authorization/);
  assert.match(source, /current_app_user_id/);
  assert.match(source, /is_workspace_member/);
  assert.match(source, /generateLink/);
  assert.match(source, /customer_portal_memberships/);
  assert.match(source, /customer_portal_invites/);
  assert.match(source, /deleteUser/);
  assert.match(source, /https:\/\/heav\.ch\/login\//);
  assert.match(source, /api\.resend\.com\/emails/);
  assert.match(source, /role="presentation"/);
  assert.ok(source.indexOf("const { error: membershipError }") < source.indexOf("await sendPortalEmail(email, invitation.properties.action_link)"));
  assert.doesNotMatch(source, /temporary password/i);
});
