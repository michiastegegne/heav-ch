import { invoicePortraitBase64, invoiceWordmarkBase64 } from "./email-inline-assets.ts";

// Keep the wordmark and portrait embedded, as in the invoice email. External
// image hosts can be blocked or loaded long after a message is delivered.
export const heavEmailAssets = [
  { filename: "heav-email-wordmark.png", content: invoiceWordmarkBase64, content_id: "heav-wordmark@heav.ch", content_type: "image/png" },
  { filename: "michias-email-profile-headroom.jpg", content: invoicePortraitBase64, content_id: "heav-profile@heav.ch", content_type: "image/jpeg" },
] as const;

export const escapeEmailHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (char) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] || char);

export const htmlFromText = (text: string) => text.trim().split(/\n{2,}/u)
  .map((paragraph) => `<p style="margin:0 0 20px;">${escapeEmailHtml(paragraph).replace(/\n/gu, "<br>")}</p>`).join("");

export function heavEmailButton(label: string, url: string) {
  if (!/^https:\/\/[a-z0-9.-]+(?:\/|$)/i.test(url)) return "";
  return `<p style="margin:25px 0 28px;"><a href="${escapeEmailHtml(url)}" style="display:inline-block;padding:12px 19px;border-radius:5px;background:#151515;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;">${escapeEmailHtml(label)} &rarr;</a></p>`;
}

export function renderHeavEmail(contentHtml: string) {
  return `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<style type="text/css">:root{color-scheme:light only;supported-color-schemes:light}body{margin:0!important;padding:0!important;background:#fff!important}@media only screen and (max-width:600px){.heav-email-outer{padding:0!important}.heav-email-container{max-width:100%!important;width:100%!important}.heav-email-header{padding:17px 20px!important}.heav-email-content{padding:24px 20px 28px!important}}</style></head>
<body bgcolor="#ffffff" style="margin:0;padding:0;background:#ffffff;color:#151515;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse;background:#ffffff;"><tr><td class="heav-email-outer" align="center" style="padding:20px 16px;"><table role="presentation" class="heav-email-container" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;max-width:600px;table-layout:fixed;border-collapse:collapse;background:#ffffff;">
<tr><td class="heav-email-header" bgcolor="#080909" style="background:#080909;background-image:linear-gradient(#080909,#080909);padding:18px 20px;"><img src="cid:heav-wordmark@heav.ch" width="154" height="35" alt="HEAV" style="display:block;width:154px;max-width:100%;height:auto;border:0;"></td></tr>
<tr><td class="heav-email-content" style="padding:28px 20px 30px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.65;color:#151515;word-break:normal;overflow-wrap:break-word;">
${contentHtml}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;table-layout:fixed;border-collapse:collapse;"><tr><td style="padding:0 0 14px;"><img src="cid:heav-profile@heav.ch" width="66" height="66" alt="Michias Tegegne" style="display:block;width:66px;height:66px;border:1px solid #151515;border-radius:50%;"></td></tr><tr><td style="width:100%;padding:0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#151515;"><strong style="display:block;font-size:17px;line-height:1.3;color:#151515;">Michias Tegegne</strong><span style="display:block;margin:3px 0 7px;color:#777777;font-size:13px;">Founder &amp; Owner | HEAV</span><a href="mailto:hello@heav.ch" style="color:#151515;text-decoration:underline;">hello@heav.ch</a><br><a href="tel:+41765188070" style="color:#777777;text-decoration:none;">+41 76 518 80 70</a><br><a href="https://michiastegegne.com" style="color:#777777;font-size:13px;text-decoration:underline;">michiastegegne.com</a></td></tr></table>
</td></tr></table></td></tr></table></body></html>`;
}
