import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const directory = fileURLToPath(new URL('../supabase/templates/', import.meta.url));
const link = (label) => `<p style="margin:24px 0 28px;"><a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:12px 19px;border-radius:5px;background:#151515;color:#fff;font-size:14px;font-weight:700;text-decoration:none;">${label} &rarr;</a></p>`;
const authMessages = {
  invite: `Hallo,<br><br>Du wurdest zum HEAV Kundenportal eingeladen. Dort findest du deine Projekte, Dateien und Dokumente.${link('Einladung annehmen')}<p style="margin:0 0 24px;">Wenn du keine Einladung erwartet hast, kannst du diese E-Mail ignorieren.</p>`,
  magic_link: `Hallo,<br><br>Hier ist dein sicherer Anmeldelink für HEAV.${link('Bei HEAV anmelden')}<p style="margin:0 0 24px;">Der Link kann nur einmal verwendet werden. Wenn du dich nicht anmelden wolltest, kannst du diese E-Mail ignorieren.</p>`,
  confirmation: `Hallo,<br><br>Bitte bestätige deine E-Mail-Adresse, um dein HEAV Konto zu aktivieren.${link('E-Mail bestätigen')}<p style="margin:0 0 24px;">Wenn du kein Konto angelegt hast, kannst du diese E-Mail ignorieren.</p>`,
  recovery: `Hallo,<br><br>Du hast einen Link zum Zurücksetzen deines HEAV Passworts angefordert.${link('Passwort zurücksetzen')}<p style="margin:0 0 24px;">Wenn du das nicht warst, kannst du diese E-Mail ignorieren.</p>`,
  email_change: `Hallo,<br><br>Bitte bestätige die Änderung deiner E-Mail-Adresse für dein HEAV Konto.${link('Neue E-Mail bestätigen')}<p style="margin:0 0 24px;">Wenn du das nicht warst, melde dich bitte bei uns.</p>`,
  reauthentication: `Hallo,<br><br>Für diese Änderung benötigen wir eine erneute Bestätigung. Dein HEAV Bestätigungscode lautet:<p style="margin:24px 0;font-size:28px;letter-spacing:.14em;font-weight:700;">{{ .Token }}</p><p style="margin:0 0 24px;">Gib diesen Code nur auf der HEAV Seite ein. Wenn du die Änderung nicht angefordert hast, kannst du diese E-Mail ignorieren.</p>`,
};

const securityMessages = {
  password_changed: 'Das Passwort für dein HEAV Konto wurde geändert. Wenn du das nicht warst, melde dich bitte sofort bei uns.',
  email_changed: 'Die E-Mail-Adresse deines HEAV Kontos wurde geändert. Wenn du das nicht warst, melde dich bitte sofort bei uns.',
  phone_changed: 'Die Telefonnummer deines HEAV Kontos wurde geändert. Wenn du das nicht warst, melde dich bitte bei uns.',
  mfa_factor_enrolled: 'Eine neue Bestätigungsmethode wurde zu deinem HEAV Konto hinzugefügt. Wenn du das nicht warst, melde dich bitte bei uns.',
  mfa_factor_unenrolled: 'Eine Bestätigungsmethode wurde aus deinem HEAV Konto entfernt. Wenn du das nicht warst, melde dich bitte bei uns.',
  identity_linked: 'Eine neue Anmeldemethode wurde mit deinem HEAV Konto verknüpft. Wenn du das nicht warst, melde dich bitte bei uns.',
  identity_unlinked: 'Eine Anmeldemethode wurde aus deinem HEAV Konto entfernt. Wenn du das nicht warst, melde dich bitte bei uns.',
};

function wrap(message) {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><style>:root{color-scheme:light only;supported-color-schemes:light}body{margin:0!important;background:#fff!important}@media only screen and (max-width:600px){.outer{padding:0!important}.container{max-width:100%!important}.header{padding:17px 20px!important}.content{padding:24px 20px 28px!important}}</style></head><body bgcolor="#ffffff" style="margin:0;padding:0;background:#fff;color:#151515;font-family:Arial,Helvetica,sans-serif;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse;background:#fff;"><tr><td class="outer" align="center" style="padding:20px 16px;"><table role="presentation" class="container" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;max-width:600px;table-layout:fixed;border-collapse:collapse;background:#fff;"><tr><td class="header" bgcolor="#080909" style="background:#080909;padding:18px 20px;"><img src="https://heav.ch/assets/images/heav-email-wordmark.png" width="154" height="35" alt="HEAV" style="display:block;width:154px;max-width:100%;height:auto;border:0;"></td></tr><tr><td class="content" style="padding:28px 20px 30px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.65;color:#151515;overflow-wrap:break-word;"><div style="margin:0 0 26px;">${message}</div><p style="margin:0 0 24px;">Liebe Grüsse<br>Michias Tegegne<br>HEAV</p><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;table-layout:fixed;border-collapse:collapse;"><tr><td style="padding:0 0 14px;"><img src="https://heav.ch/assets/images/michias-email-profile-headroom.jpg" width="66" height="66" alt="Michias Tegegne" style="display:block;width:66px;height:66px;border:1px solid #151515;border-radius:50%;"></td></tr><tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#151515;"><strong style="display:block;font-size:17px;color:#151515;">Michias Tegegne</strong><span style="display:block;margin:3px 0 7px;color:#777;font-size:13px;">Founder &amp; Owner | HEAV</span><a href="mailto:hello@heav.ch" style="color:#151515;text-decoration:underline;">hello@heav.ch</a><br><a href="tel:+41765188070" style="color:#777;text-decoration:none;">+41 76 518 80 70</a><br><a href="https://michiastegegne.com" style="color:#777;font-size:13px;text-decoration:underline;">michiastegegne.com</a></td></tr></table></td></tr></table></td></tr></table></body></html>`;
}

await mkdir(directory, { recursive:true });
for (const [name, message] of Object.entries(authMessages)) {
  await writeFile(`${directory}/${name}.html`, wrap(message) + '\n');
}
for (const [name, message] of Object.entries(securityMessages)) {
  await writeFile(`${directory}/${name}_notification.html`, wrap(`Hallo,<br><br>${message}`) + '\n');
}
