import GalleryClient from './gallery-client';
export const metadata={title:'Galerie · HEAV',robots:{index:false,follow:false}};
export default async function GalleryPage({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  return <GalleryClient id={id}/>;
}
