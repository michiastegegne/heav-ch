Warning: truncated output (original token count: 32145)
Total output lines: 2124

import { test, expect } from "@playwright/test";

import { assertStudioEditorialTheme } from './theme-assertions.js';
const base = "http://127.0.0.1:4180";
const pngFixture = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEUlEQVR4nGP4z8DA8B+MgBgAHfAD/dPQfSYAAAAASUVORK5CYII=",
  "base64",
);

async function assertHealthy(page, errors) {
  const metrics = await page.evaluate(() => ({
    innerWidth,
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(metrics.clientWidth).toBe(metrics.innerWidth);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
  expect(errors).toEqual([]);
}

async function mockStudioSupabase(page, overrides = {}) {
  await page.addInitScript(() => localStorage.setItem("__heavStudioSession", "1"));
  await page.route(`${base}/studio/`, async (route) => {
    const response = await route.fetch();
    const html = (await response.text()).replace('data-assistant-enabled="false"', 'data-assistant-enabled="true"');
    await route.fulfill({ response, body: html });
  });
  await page.route("https://bkazlpqjvbuhwmjcwexn.supabase.co/functions/v1/invoice-document", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/pdf", body: "%PDF-1.4\\n% HEAV test PDF\\n%%EOF" });
  });
  await page.route("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/+esm", async (route) => {
    await route.fulfill({
      contentType: "application/javascript",
      body: `const store = {
        customers: [
          { id: "c1", company: "Nordlicht AG", contact_name: "Anna Keller", email: "anna@nordlicht.example", phone: "", city: "Basel", postal_code: "4051", address_line1: "Teststrasse 1", country: "Schweiz" },
          { id: "c2", company: "Atelier Morgen", contact_name: "Noah Frei", email: "noah@morgen.example", phone: "", city: "Zürich", postal_code: "8004", address_line1: "Testweg 2", country: "Schweiz" }
        ],
        customer_departments: [
          { id: "d1", customer_id: "c1", owner_id: "owner-test", name: "Berufsbildung", code: "EDU", contact_name: "Anna Keller", contact_email: "anna@nordlicht.example", is_default: true, active: true },
          { id: "d2", customer_id: "c1", owner_id: "owner-test", name: "Jugend", code: "YOUTH", contact_name: "Nina Jugend", contact_email: "jugend@nordlicht.example", is_default: false, active: true },
          { id: "d3", customer_id: "c2", owner_id: "owner-test", name: "Allgemein", code: "GENERAL", contact_name: "Noah Frei", contact_email: "noah@morgen.example", is_default: true, active: true }
        ],
        projects: [
          { id: "p1", customer_id: "c1", department_id: "d1", title: "Brand Film 2026", status: "active", budget_rappen: 1850000, start_date: "2026-07-15", due_date: "2026-09-18", description: "Brand Film" },
          { id: "p2", customer_id: "c2", department_id: "d3", title: "Campaign Content", status: "planning", budget_rappen: 920000, start_date: "2026-08-20", due_date: "2026-10-02", description: "Campaign" }
        ],
        invoices: [
          { id: "i1", customer_id: "c1", department_id: "d1", project_id: "p1", invoice_number: "HEAV-2026-001", payment_reference: "RF51HEAV2026000001", issue_date: "2026-07-28", due_date: "2026-08-27", status: "sent", subtotal_rappen: 850000, tax_rappen: 68850, total_rappen: 918850, tax_rate: 8.1, invoice_items: [] },
          { id: "i2", customer_id: "c2", department_id: "d3", project_id: "p2", invoice_number: "HEAV-2026-002", payment_reference: "RF24HEAV2026000002", issue_date: "2026-08-01", due_date: "2026-08-31", status: "sent", subtotal_rappen: 50820, tax_rappen: 0, total_rappen: 50820, tax_rate: 0, invoice_items: [
            { position: 1, description: "Foto- & Videoproduktion vor Ort", quantity: 2.75, unit_price_rappen: 15000 },
            { position: 2, description: "Persönlicher Sonderrabatt", quantity: 1, unit_price_rappen: -6190 },
            { position: 3, description: "Foto-/Equipment-Zuschlag", quantity: 1, unit_price_rappen: 10000 },
            { position: 4, description: "An- und Rückreise", quantity: 1, unit_price_rappen: 5760 }
          ] }
        ],
        offers: [
          { id: "o1", customer_id: "c1", department_id: "d1", project_id: "p1", offer_number: "HEAV-O-2026-001", title: "Brand Film Produktion", issue_date: "2026-09-01", valid_until: "2026-10-01", status: "draft", subtotal_rappen: 500000, tax_rappen: 40500, total_rappen: 540500, tax_rate: 8.1, notes: "Produktion gemäss Briefing.", terms: "Mit der Annahme ist die Offerte verbindlich.", offer_items: [{ position: 1, description: "Produktion", quantity: 1, unit_price_rappen: 500000 }] }
        ],
        workspaces: [{ id: "w1", name: "HEAV", slug: "hive", owner_id: "owner-test", status: "active" }],
        workspace_settings: [{ workspace_id: "w1", business_name: "HEAV", legal_name: "HEAV", contact_name: "Michias Tegegne", email: "hello@heav.ch", iban: "", default_tax_rate: 8.1, default_due_days: 30, invoice_prefix: "HEAV", currency: "CHF", primary_color: "#090a08", secondary_color: "#eeeae0", accent_color: "#d7ff38" }],
        products: [],
        company_settings: [{ company_name: "HEAV", owner_name: "Michias Tegegne", email: "hello@heav.ch", iban: "", default_tax_rate: 8.1, default_due_days: 30 }],
        activity_events: [],
        email_delivery_logs: [{ id: "mail1", template_key: "invoice_send", status: "sent", recipient_email: "anna@nordlicht.example", recipient_name: "Anna", customer_id: "c1", subject: "Rechnung HEAV-2026-001", text_body: "Hallo Anna – Deine Rechnung ist bereit.", provider_id: "resend-test-1", created_at: "2026-09-10T12:00:00Z" }],
        email_templates: [],
        customer_portal_memberships: [],
        customer_portal_requests: [{ id: "r1", company: "Studio Nord", contact_name: "Lea Meier", email: "lea@studio-nord.example", phone: "+41 79 123 45 67", message: "Zugang für die Filmabnahme 2026.", status: "pending", created_at: "2026-09-09T10:00:00Z" }],
        assistant_threads: [],
        assistant_messages: []
      };
      Object.assign(store, ${JSON.stringify(overrides)});
      for (const table of ["customers", "customer_departments", "projects", "invoices", "offers", "products", "customer_portal_requests", "activity_events", "email_delivery_logs", "email_templates"]) {
        if (Array.isArray(store[table])) store[table] = store[table].map((row) => ({ workspace_id: "w1", ...row }));
      }
      const result = (data) => ({ data, error: null });
      export function createClient() {
        return {
          auth: {
            getSession: async () => ({ data: { session: { access_token: "test", user: { id: "owner-test" } } }, error: null }),
            signOut: async () => ({ error: null })
          },
          from(table) {
            const filters = [];
            const rows = () => (store[table] || []).filter((row) => filters.every(([column, value]) => row[column] === value));
            const builder = {
              select() { return builder; },
              eq(column, value) { filters.push([column, value]); return builder; },
              order: async () => result(rows()),
              maybeSingle: async () => result(rows()[0] || null),
              limit() { return builder; },
              insert(payload) { const row = { id: crypto.randomUUID(), ...payload }; store[table].push(row); if (table === "customers") store.customer_departments.push({ id: crypto.randomUUID(), customer_id: row.id, owner_id: row.owner_id, name: "Allgemein", code: "GENERAL", is_default: true, active: true }); return { select() { return { single: async () => result({ id: row.id }) }; }, then(resolve) { return Promise.resolve(result(null)).then(resolve); } }; },
              update: (payload) => { builder.__update = payload; return builder; },
              upsert: async (payload) => { if (table === "email_templates") window.__lastEmailTemplate = payload; store[ta…28145 tokens truncated…
  await expect(page.locator('.project-doc-scroll tbody tr')).toHaveCount(1);
  await page.locator('[data-sort-project-documents]').click();
  await expect(page.locator('[data-sort-project-documents]')).toHaveAttribute('aria-label', /absteigend/);
  await page.locator('.project-doc-search input').fill('nicht vorhanden');
  await expect(page.locator('.project-doc-empty')).toBeVisible();
  await page.locator('[data-project-focus="p2"]').first().click();
  await expect(page.locator('.project-doc-filters .is-active')).toContainText('Alle');
  await expect(page.locator('.project-doc-scroll')).toContainText('HEAV-2026-002');
  await expect(page.locator('.project-doc-scroll')).not.toContainText('HEAV-2026-001');
  await page.locator('[data-scroll-project-register]').click();
  await expect(page.locator('#project-register')).toBeInViewport();
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: 'qa/operator-preview-projects-1920.png' });
  await page.close();
});

test("Studio: Projekt-Canvas bleibt in echter 390px-Ansicht vollständig bedienbar", async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await mockStudioSupabase(page);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await page.goto(`${base}/studio/`);
  const topbarAction = await page.locator('.topbar .studio-topbar-actions > .primary-action').evaluate(element => ({
    width: element.getBoundingClientRect().width,
    height: element.getBoundingClientRect().height,
    fontSize: getComputedStyle(element).fontSize,
  }));
  expect(topbarAction.width).toBe(44);
  expect(topbarAction.height).toBeGreaterThanOrEqual(44);
  expect(topbarAction.fontSize).toBe('0px');
  await page.getByRole("button", { name: "Menü öffnen" }).click();
  await page.locator('.nav-link[data-view="projects"]').click();
  await expect(page.locator("#admin-shell")).not.toHaveClass(/nav-open/);
  await page.waitForTimeout(350);
  const mobileHeader = await page.evaluate(() => {
    const rect = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
    return { copy: rect('.studio-topbar-copy'), actions: rect('.studio-topbar-actions'), switcher: rect('.studio-skin-switch') };
  });
  expect(mobileHeader.copy.width).toBeGreaterThan(300);
  expect(mobileHeader.actions.y).toBeGreaterThanOrEqual(mobileHeader.copy.y + mobileHeader.copy.height);
  expect(mobileHeader.switcher.x + mobileHeader.switcher.width).toBeLessThanOrEqual(390);
  const canvas = page.locator(".project-canvas");
  await expect(canvas).toBeVisible();
  const metrics = await canvas.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
    snapType: getComputedStyle(element).scrollSnapType,
    panelWidths: [...element.querySelectorAll('.project-canvas-track > header,.project-canvas-track > .project-module-grid > article,.project-canvas-track > section')].map(item => Math.round(item.getBoundingClientRect().width)),
    panelHeights: [...element.querySelectorAll('.project-canvas-track > header,.project-canvas-track > .project-module-grid > article,.project-canvas-track > section')].map(item => Math.round(item.getBoundingClientRect().height)),
  }));
  expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);
  expect(metrics.snapType).toContain('x');
  expect(metrics.panelWidths).toHaveLength(6);
  expect(metrics.panelWidths.every(width => width >= 300 && width < 390)).toBe(true);
  expect(metrics.panelHeights.every(height => height >= 330 && height <= 355)).toBe(true);
  await canvas.evaluate(element => element.scrollTo({ left: element.scrollWidth, behavior: 'auto' }));
  await expect.poll(() => canvas.evaluate(element => Math.round(element.scrollLeft + element.clientWidth))).toBeGreaterThanOrEqual(metrics.scrollWidth - 2);
  const action = canvas.locator('[data-create="invoice"]');
  const box = await action.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  await assertHealthy(page, errors);
  await page.evaluate(() => scrollTo(0, 0));
  await canvas.evaluate(element => element.scrollTo({ left: 0, behavior: 'auto' }));
  await expect.poll(() => canvas.evaluate(element => Math.round(element.scrollLeft))).toBe(0);
  await page.screenshot({ path: "qa/admin-project-canvas-mobile.png", fullPage: true });
  await page.close();
});


test("Studio: Offerte wird erstellt und per geschütztem Portal-Link versendet", async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await mockStudioSupabase(page);
  await page.goto(`${base}/studio/`);
  await page.locator('.nav-link[data-view="invoices"]').click();
  await page.getByRole("navigation", { name: "Finanzen" }).getByRole("button", { name: "Offerten" }).click();
  await expect(page.getByRole("heading", { name: "Offerten" })).toBeVisible();
  await page.getByRole("button", { name: /Neue Offerte/ }).click();
  await page.locator('select[name="customer_id"]').selectOption("c1");
  await page.getByLabel("Titel *").fill("Social Cutdowns");
  await page.locator(".invoice-item").first().getByLabel("Leistung").fill("Schnitt");
  await page.locator(".invoice-item").first().getByLabel("Einzelpreis in CHF").fill("1200");
  await page.getByRole("button", { name: "Speichern" }).click();
  const newOfferRow = page.locator(".data-table tbody tr").filter({ hasText: "Social Cutdowns" });
  await expect(newOfferRow).toBeVisible();
  await newOfferRow.getByRole("button", { name: "Offerte per E-Mail senden" }).click();
  await page.getByRole("button", { name: "Jetzt senden" }).click();
  await expect.poll(() => page.evaluate(() => window.__lastOfferEmail)).toMatchObject({ offerId: expect.any(String) });
  await expect(page.locator(".data-table tbody tr").first()).toContainText("Versendet");
  await page.close();
});

test("Studio: Offertenversand behält denselben Request-Key nach einem Providerfehler", async ({ page }) => {
  await mockStudioSupabase(page);
  await page.goto(`${base}/studio/`);
  await page.locator('.nav-link[data-view="invoices"]').click();
  await page.getByRole("navigation", { name: "Finanzen" }).getByRole("button", { name: "Offerten" }).click();
  const offerRow = page.locator(".data-table tbody tr").filter({ hasText: "HEAV-O-2026-001" });
  await page.evaluate(() => { window.__offerSendFailures = 1; });
  await offerRow.getByRole("button", { name: "Offerte per E-Mail senden" }).click();
  await page.getByRole("button", { name: "Jetzt senden" }).click();
  await expect(page.locator("#toast")).toContainText("E-Mail konnte nicht gesendet werden");
  await offerRow.getByRole("button", { name: "Offerte per E-Mail senden" }).click();
  await page.getByRole("button", { name: "Jetzt senden" }).click();
  await expect.poll(() => page.evaluate(() => window.__offerSendAttempts?.length)).toBe(2);
  const requestKeys = await page.evaluate(() => window.__offerSendAttempts.map((attempt) => attempt.requestKey));
  expect(requestKeys[0]).toBe(requestKeys[1]);
});

test("Studio: Projekte werden einer Kundenabteilung zugeordnet", async ({ page }) => {
  await mockStudioSupabase(page);
  await page.goto(`${base}/studio/`);
  await page.locator('.nav-link[data-view="projects"]').click();
  await page.locator('[data-create="project"]').first().click();
  await page.locator('select[name="customer_id"]').selectOption("c1");
  const department = page.locator('select[name="department_id"]');
  await expect(page.locator(".form-disclosure")).toBeVisible();
  await expect(department).toBeHidden();
  await page.locator(".form-disclosure summary").click();
  await expect(department).toBeVisible();
  await expect(department).toContainText("Berufsbildung");
  await expect(department).toContainText("Jugend");
});
