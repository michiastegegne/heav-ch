import { PDFDocument, StandardFonts } from 'npm:pdf-lib@1.17.1';

type Offer = {
  offer_number: string; title: string; issue_date: string; valid_until: string;
  subtotal_rappen: number; tax_rappen: number; total_rappen: number;
  notes: string | null; terms: string | null;
  offer_items: { description: string; quantity: number; unit_price_rappen: number; position: number }[];
};

type OfferLine = { description:string; quantity:number; unit_price_rappen:number; position:number };
function groupOfferItems<T extends OfferLine>(items: T[]) {
  const groups: { name:string; items:{item:T; label:string; amount:number}[]; total:number }[] = [];
  for (const item of [...items].sort((a,b)=>a.position-b.position)) {
    const raw = item.description.trim();
    const match = raw.match(/^(?:\d{2}\s+)?(Pre[- ]Production|Post[- ]Production|Production)\s*[·:–—|]\s*(.+)$/i)
      || raw.match(/^\d{2}\s+([^·]+?)\s*·\s*(.+)$/);
    const name = match ? match[1].trim() : '';
    const label = match ? match[2].trim() : raw;
    const amount = Math.round(Number(item.quantity)*Number(item.unit_price_rappen));
    let group=groups[groups.length-1];
    if (!group || group.name!==name) { group={name,items:[],total:0}; groups.push(group); }
    group.items.push({item,label,amount}); group.total+=amount;
  }
  return groups;
}

export async function offerPdf(offer: Offer, issuer: string, customer: string, currency: string) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const amount = (rappen: number) => new Intl.NumberFormat('de-CH', { style: 'currency', currency }).format(rappen / 100);
  const date = (value: string) => value.split('-').reverse().join('.');
  const width = 499;
  let page = pdf.addPage([595, 842]);
  let y = 790;

  function write(text: string, size = 11, font = regular) {
    const safe = Array.from(text, char => {
      if (char === '\n') return char;

      try { font.encodeText(char); return char; }
      catch { return /\s/u.test(char) ? ' ' : '?'; }
    }).join('');
    for (const paragraph of safe.split(/\r?\n/)) {
      let line = '';
      const draw = (value: string) => {
        if (y < 48) { page = pdf.addPage([595, 842]); y = 790; }
        page.drawText(value.trimEnd(), { x: 48, y, size, font });
        y -= size + 6;
      };
      for (const word of paragraph.split(' ')) {
        const next = line ? line + ' ' + word : word;
        if (font.widthOfTextAtSize(next, size) <= width) { line = next; continue; }
        if (line) draw(line);
        line = '';
        for (const char of word) {
          if (font.widthOfTextAtSize(line + char, size) > width) { draw(line); line = ''; }
          line += char;
        }
      }
      draw(line);
    }
  }

  pdf.setTitle('Offerte ' + offer.offer_number);
  write(issuer, 14, bold);
  y -= 22;
  write('Offerte ' + offer.offer_number, 25, bold);
  write(offer.title, 14, bold);
  write('Für ' + customer);
  write('Datum ' + date(offer.issue_date) + '  ·  Gültig bis ' + date(offer.valid_until));
  y -= 20;
  for (const group of groupOfferItems(offer.offer_items)) {
    if (group.name) {
      if (y < 115) { page = pdf.addPage([595,842]); y = 790; }
      y -= 5;
      write(group.name + '  ·  ' + amount(group.total), 12, bold);
      y -= 1;
    }
    for (const {item,label,amount:lineAmount} of group.items) {
      if (y < 85) { page = pdf.addPage([595,842]); y = 790; }
      write(label, 10, group.name ? regular : bold);
      write(item.quantity + ' × ' + amount(item.unit_price_rappen) + '  =  ' + amount(lineAmount), 9);
      y -= 1;
    }
  }
  y -= 10;
  write('Zwischensumme  ' + amount(offer.subtotal_rappen));
  if (offer.tax_rappen) write('Steuern  ' + amount(offer.tax_rappen));
  write('Total  ' + amount(offer.total_rappen), 14, bold);
  if (offer.notes) { y -= 16; write(offer.notes); }
  if (offer.terms) {
    y -= 16;
    write('Weitere Informationen und Bedingungen', 11, bold);
    write(offer.terms);
  }
  return pdf.save();
}
