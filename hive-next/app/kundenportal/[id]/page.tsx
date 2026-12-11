import SharedPortal from './shared-portal';

export const metadata={title:'Kundenportal · HEAV',robots:{index:false,follow:false}};
export default async function Page({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  return <><meta name="referrer" content="no-referrer"/><SharedPortal id={id}/></>;
}
