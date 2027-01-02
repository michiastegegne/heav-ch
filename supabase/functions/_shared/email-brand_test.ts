import { heavEmailAssets, heavEmailButton, htmlFromText, renderHeavEmail } from './email-brand.ts';

Deno.test('HEAV mails use the invoice header and signature without injecting customer HTML', () => {
  const content = htmlFromText('Hallo Dean\n\nNeues Video: <privat>');
  const html = renderHeavEmail(content + heavEmailButton('Video ansehen', 'https://heav.ch/client/'));
  if (!html.includes('cid:heav-wordmark@heav.ch') || !html.includes('cid:heav-profile@heav.ch')) throw new Error('Brand images missing');
  if (!html.includes('Founder &amp; Owner | HEAV') || !html.includes('mailto:hello@heav.ch')) throw new Error('Signature missing');
  if (!html.includes('&lt;privat&gt;') || html.includes('<privat>')) throw new Error('Text was not escaped');
  if (!html.includes('href="https://heav.ch/client/"')) throw new Error('Portal CTA missing');
  if (heavEmailAssets.length !== 2 || !heavEmailAssets.every((asset) => asset.content.length > 1000)) throw new Error('Embedded assets missing');
  if (heavEmailButton('Click', 'javascript:alert(1)') !== '') throw new Error('Unsafe URL accepted');
});
