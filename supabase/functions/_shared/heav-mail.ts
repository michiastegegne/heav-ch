export function accessLink(token: string, type: string, next = "/client/") {
  const url = new URL("https://heav.ch/login/");
  url.searchParams.set("next", next);
  url.hash = new URLSearchParams({heav_token: token, heav_type: type}).toString();
  return url.href;
}

export function renderHeavMail(body: string) {
  return `<!doctype html><html lang="de-CH"><body style="background:#fff;color:#151515;font:16px/1.55 Arial,sans-serif"><div style="max-width:680px;margin:auto;padding:20px">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#080909;margin-bottom:26px"><tr><td style="padding:18px 20px"><img src="https://heav.ch/assets/images/heav-email-wordmark.png" width="154" height="35" alt="HEAV" style="display:block;color:white"></td></tr></table>
  ${body}
  <p>Liebe Grüsse<br>Michias Tegegne<br>HEAV</p>
  <table role="presentation" cellspacing="0" cellpadding="0"><tr><td style="padding-right:18px"><img src="https://heav.ch/assets/images/michias-email-profile-headroom.jpg" width="88" height="88" alt="Michias Tegegne" style="display:block;border:1px solid #151515;border-radius:50%"></td><td style="font:15px/1.45 Arial,sans-serif"><strong style="font-size:18px">Michias Tegegne</strong><br><span style="color:#777">Founder &amp; Owner | HEAV</span><br><a href="mailto:hello@heav.ch" style="color:#151515">hello@heav.ch</a><br><a href="tel:+41765188070" style="color:#777">+41 76 518 80 70</a><br><a href="https://michiastegegne.com" style="color:#777">michiastegegne.com</a></td></tr></table>
  </div></body></html>`;
}

export function accessEmail(link: string) {
  return renderHeavMail(`<p>Hallo</p><p>Hier ist dein persönlicher Link zum HEAV Kundenportal.</p><p><a style="display:inline-block;background:#080909;color:#fff;padding:12px 18px;text-decoration:none;font-weight:bold" href="${link.replace(/&/g,"&amp;")}">Kundenportal öffnen</a></p><p>Der Link ist einmalig verwendbar.</p>`);
}
