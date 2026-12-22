import {doc,getDocFromServer} from "firebase/firestore";
export const MAX_PHOTOS=4,MAX_PHOTO_LENGTH=180000,MAX_PHOTO_EDGE=1280;
export const photoRef=(eventRef)=>doc(eventRef,"prilozi","fotografije");
export function validatePhotos(images){
  if(!Array.isArray(images)||images.length>MAX_PHOTOS)throw Error("Najviše četiri fotografije po događaju.");
  const ids=new Set();
  for(const p of images){
    if(!p||typeof p.id!=="string"||!p.id||p.id.length>80||ids.has(p.id)||typeof p.name!=="string"||p.name.length>180||!p.name||!Number.isInteger(p.width)||!Number.isInteger(p.height)||p.width<1||p.height<1||p.width>MAX_PHOTO_EDGE||p.height>MAX_PHOTO_EDGE||typeof p.dataUrl!=="string"||p.dataUrl.length>MAX_PHOTO_LENGTH||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(p.dataUrl))throw Error("Neispravan fotografski prilog.");
    ids.add(p.id);
  }
  return images;
}
export async function compressPhoto(file){
  if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("Odaberi JPG, PNG ili WebP fotografiju.");
  if(file.size>20*1024*1024)throw Error("Fotografija je veća od 20 MB.");
  const bitmap=await createImageBitmap(file);
  try{
    const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
    let scale=Math.min(1,MAX_PHOTO_EDGE/Math.max(bitmap.width,bitmap.height));
    for(let i=0;i<8;i++){
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      for(const q of [.82,.68,.52]){
        const dataUrl=canvas.toDataURL("image/jpeg",q);
        if(dataUrl.length<=MAX_PHOTO_LENGTH)return validatePhotos([{id:crypto.randomUUID(),name:file.name.slice(0,180)||"Fotografija",width:canvas.width,height:canvas.height,dataUrl}])[0];
      }
      scale*=.75;
    }
    throw Error("Fotografiju nije moguće dovoljno smanjiti.");
  }finally{bitmap.close();}
}
export async function loadEventPhotos(db,orgId,event){
  if(!event?.intervencijaFotoCount)return [];
  const snapshot=await getDocFromServer(photoRef(doc(db,"orgs",orgId,"dogadaji",event.id)));
  const images=validatePhotos(snapshot.data()?.images);
  if(images.length!==event.intervencijaFotoCount)throw Error("Fotografije su u međuvremenu izmijenjene. Osvježi prikaz.");
  return images;
}
