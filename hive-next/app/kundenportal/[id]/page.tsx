import type { Metadata, Viewport } from 'next';
import SharedPortal from './shared-portal';

const title='HEAV · Kundenportal';
const description='Dein privater Kundenbereich für Projekte, Medien und Dokumente. Persönlich betreut von HEAV Filmproduktion.';
export const metadata:Metadata={
  title,description,applicationName:'HEAV',appleWebApp:{capable:true,title:'HEAV',statusBarStyle:'black-translucent'},robots:{index:false,follow:false},
  openGraph:{title,description,type:'website',siteName:'HEAV',locale:'de_CH',images:[{url:'https://os.michiastegegne.com/branding/heav-portal-og.png',width:1200,height:630,alt:'HEAV Filmproduktion'}]},
  twitter:{card:'summary_large_image',title,description,images:['https://os.michiastegegne.com/branding/heav-portal-og.png']},
  icons:{icon:[{url:'/branding/heav-icon.png',type:'image/png',sizes:'192x192'}],apple:[{url:'/branding/heav-apple.png',sizes:'180x180',type:'image/png'}]},
  manifest:null,
};
export const viewport:Viewport={themeColor:'#181818'};
export default async function Page({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  return <><meta name="referrer" content="no-referrer"/><SharedPortal id={id}/></>;
}
