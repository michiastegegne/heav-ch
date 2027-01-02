import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'npm:pdf-lib@1.17.1';

type Offer = {
  offer_number:string;title:string;issue_date:string;valid_until:string;
  subtotal_rappen:number;tax_rappen:number;total_rappen:number;notes:string|null;terms:string|null;
  offer_items:{description:string;quantity:number;unit_price_rappen:number;position:number}[];
};
export async function offerPdf(offer:Offer,issuer:string,customer:string,currency:string){
  const pdf=await PDFDocument.create();
  const regular=await pdf.embedFont(StandardFonts.Helvetica);
  const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink=rgb(.08,.08,.08),muted=rgb(.38,.38,.38),line=rgb(.82,.82,.82);
  const money=(rappen:number)=>`${currency} ${new Intl.NumberFormat('de-CH',{minimumFractionDigits:rappen%100?2:0,maximumFractionDigits:2}).format(Math.abs(rappen)/100).replaceAll("'","’")}${rappen%100?'':'.–'}`;
  const date=(value:string)=>value.split('-').reverse().join('.');
  let page=pdf.addPage([595.28,841.89]),y=790;
  function safe(text:string,font:PDFFont){return Array.from(text,c=>{if(c==='−')return '-';try{font.encodeText(c);return c;}catch{return /\s/u.test(c)?' ':'?';}}).join('');}
  function ensure(height:number){if(y-height<55){page=pdf.addPage([595.28,841.89]);y=790;}}
  function text(value:string,size=11,font=regular,color=ink,width=499){
    for(const paragraph of safe(value,font).split(/\r?\n/)){
      let row='';
      const draw=()=>{ensure(size+6);page.drawText(row.trimEnd(),{x:48,y,size,font,color});y-=size+6;row='';};
      for(const word of paragraph.split(' ')){
        if(row&&font.widthOfTextAtSize(row+' '+word,size)>width)draw();
        for(const c of (row?' ':'')+word){if(font.widthOfTextAtSize(row+c,size)>width)draw();row+=c;}
      }
      draw();
    }
  }
  function rule(){page.drawLine({start:{x:48,y},end:{x:547,y},thickness:.6,color:line});}
  function right(value:string,size=12,font=bold,color=ink){value=safe(value,font);page.drawText(value,{x:547-font.widthOfTextAtSize(value,size),y,size,font,color});}
  function totalRow(label:string,value:string,size=12,font=regular){ensure(30);right(value,size,font);text(label,size,font);y-=6;}
  pdf.setTitle('Offerte '+offer.offer_number);pdf.setAuthor(issuer);
  text('HEAV',20,bold);y-=20;
  text('OFFERTE · '+customer.toLocaleUpperCase('de-CH'),10,regular,muted);y-=8;
  text(offer.title,24,bold);y-=6;
  text(offer.offer_number+' · '+date(offer.issue_date)+' · Gültig bis '+date(offer.valid_until),9,regular,muted);y-=20;
  const items=[...offer.offer_items].sort((a,b)=>a.position-b.position);
  let regularTotal=0,discount=0;
  for(const item of items){
    const amount=Math.round(Number(item.quantity)*Number(item.unit_price_rappen));
    if(Number(item.unit_price_rappen)<0){discount+=amount;continue;}
    regularTotal+=amount;
    const match=item.description.match(/^(\d{2})\s+(Pre-Production|Post-Production|Production)\s*[·:]\s*([\s\S]+)$/i);
    const title=match?`${match[1]} — ${match[2]}`:item.description;
    ensure(130);rule();y-=28;
    right(money(amount),12,bold);text(title,13,bold,ink,370);
    if(match)text(match[3],11,regular,muted,420);
    text(`${item.quantity}${match?' Std.':''} × ${money(Number(item.unit_price_rappen)).replace('.–','')}`,10,regular,muted);y-=18;
  }
  ensure(140);rule();y-=30;
  if(discount<0){totalRow('Regulärer Preis',money(regularTotal));totalRow(`Sonderrabatt (${Math.round(-discount/regularTotal*100)} %)`, '− '+money(discount));}
  if(offer.tax_rappen)totalRow('Steuern',money(offer.tax_rappen));
  rule();y-=34;right(money(offer.total_rappen),24,bold);text('Gesamtbetrag',13,bold);y-=28;
  if(offer.notes||offer.terms){
    page=pdf.addPage([595.28,841.89]);y=790;
    text('HEAV · Offerte '+offer.offer_number,12,bold);y-=18;
    if(offer.notes){text('Projektinformationen',14,bold);text(offer.notes,10,regular,muted);y-=18;}
    if(offer.terms){text('Vertrags-, Nutzungs- und Zahlungsbedingungen',14,bold);y-=8;text(offer.terms,10,regular,ink);}
  }
  pdf.getPages().forEach((p,index)=>{p.drawText(`${offer.offer_number} · ${index+1} / ${pdf.getPageCount()}`,{x:48,y:28,font:regular,size:8,color:muted});});
  return pdf.save();
}
