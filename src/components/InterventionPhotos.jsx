import {useEffect,useState} from "react";
import {db} from "../lib/firebase";
import {MAX_PHOTOS,compressPhoto,loadEventPhotos} from "../services/interventionPhotos";
export function PhotoEditor({images,onChange,busy,onBusy,disabled}){
  const [error,setError]=useState("");
  async function add(e){
    const files=[...e.target.files];e.target.value="";
    if(!files.length)return;
    if(images.length+files.length>MAX_PHOTOS){setError("Možeš dodati najviše četiri fotografije.");return;}
    onBusy(true);setError("");
    try{const next=[];for(const file of files)next.push(await compressPhoto(file));onChange([...images,...next]);}
    catch(e){setError(e.message||"Fotografiju nije moguće obraditi.");}
    finally{onBusy(false);}
  }
  return <><div className="ev-photo-grid">{images.map(p=><figure key={p.id}><img src={p.dataUrl} alt={p.name}/><figcaption>{p.name}</figcaption><button type="button" className="ev-quiet" disabled={disabled||busy} onClick={()=>onChange(images.filter(x=>x.id!==p.id))}>Ukloni</button></figure>)}</div><label className="ev-photo-upload"><span>{busy?"Obrada fotografija…":"Dodaj fotografije"}</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={disabled||busy||images.length>=MAX_PHOTOS} onChange={add}/></label><small className="ev-muted">{images.length}/{MAX_PHOTOS} · JPG, PNG ili WebP; fotografije se automatski smanjuju. Spremaju se tek sa zapisom.</small>{error&&<p role="alert" className="ev-form-error">{error}</p>}</>;
}
export function PhotoGallery({orgId,event}){
  const [photos,setPhotos]=useState([]),[status,setStatus]=useState("loading"),[retry,setRetry]=useState(0);
  useEffect(()=>{
    let live=true;setStatus("loading");setPhotos([]);
    loadEventPhotos(db,orgId,event).then(p=>{if(live){setPhotos(p);setStatus("ready");}}).catch(()=>{if(live)setStatus("error");});
    return()=>{live=false;};
  },[orgId,event.id,event.intervencijaFotoCount,event.updatedAt,retry]);
  if(status==="loading")return <p>Učitavanje fotografija…</p>;
  if(status==="error")return <button type="button" className="ev-quiet" onClick={()=>setRetry(x=>x+1)}>Fotografije nisu dostupne. Pokušaj ponovno.</button>;
  return <div className="ev-photo-grid">{photos.map(p=><figure key={p.id}><img src={p.dataUrl} alt={p.name}/><figcaption>{p.name}</figcaption><a download={p.name.replace(/\.[^.]+$/,"")+".jpg"} href={p.dataUrl}>Preuzmi JPG</a></figure>)}</div>;
}
