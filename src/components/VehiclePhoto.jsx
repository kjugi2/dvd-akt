import {useEffect,useState} from "react";
import {db} from "../lib/firebase";
import {loadVehiclePhoto} from "../services/vehiclePhotos";
import {compressPhoto} from "../services/interventionPhotos";
import {vehicleLabel} from "../pages/vozilaUtils";
export function useVehiclePhoto(orgId,vehicle){
  const marker=vehicle?.voziloFotoId||"",id=vehicle?.id;
  const [state,setState]=useState({key:"",photo:null,status:"ready"}),[retry,setRetry]=useState(0);
  const key=orgId+"/"+id+"/"+marker;
  useEffect(()=>{
    let live=true;
    if(!marker){setState({key,photo:null,status:"ready"});return;}
    setState({key,photo:null,status:"loading"});
    loadVehiclePhoto(db,orgId,{id,voziloFotoId:marker}).then(photo=>{if(live)setState({key,photo,status:"ready"});}).catch(()=>{if(live)setState({key,photo:null,status:"error"});});
    return()=>{live=false;};
  },[key,retry]);
  return {...(state.key===key?state:{photo:null,status:marker?"loading":"ready"}),retry:()=>setRetry(v=>v+1)};
}
export function VehicleCardPhoto({orgId,vehicle}){
  const {photo,status,retry}=useVehiclePhoto(orgId,vehicle);
  if(!vehicle.voziloFotoId)return null;
  return <div className="vc-photo-cover">{photo?<img src={photo.dataUrl} alt={vehicleLabel(vehicle)} loading="lazy"/>:status==="error"?<button type="button" className="vc-quiet" onClick={retry}>Fotografija nije dostupna – pokušaj ponovno</button>:<span>Učitavanje fotografije…</span>}</div>;
}
export function VehiclePhotoInput({photo,status,retry,disabled,busy,onBusy,onChange}){
  const [error,setError]=useState("");
  async function pick(e){
    const file=e.target.files?.[0];e.target.value="";
    if(!file)return;
    onBusy(true);setError("");
    try{onChange(await compressPhoto(file));}catch(e){setError(e.message||"Fotografiju nije moguće obraditi.");}
    finally{onBusy(false);}
  }
  return <div className="vc-photo-editor">
    {photo&&<img src={photo.dataUrl} alt="Fotografija vozila"/>}
    {status==="loading"?<p>Učitavanje fotografije…</p>:status==="error"?<button type="button" className="vc-quiet" onClick={retry}>Fotografija nije dostupna – pokušaj ponovno</button>:<>
      <label className="vc-photo-input"><strong>{busy?"Obrada fotografije…":photo?"Zamijeni fotografiju":"Dodaj fotografiju"}</strong><input type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled||busy} onChange={pick}/></label>
      {photo&&<button type="button" className="vc-quiet" disabled={disabled||busy} onClick={()=>{onChange(null);setError("");}}>Ukloni fotografiju</button>}
      <p>JPG, PNG ili WebP. Fotografija se sprema uz vozilo i automatski smanjuje.</p>
    </>}
    {error&&<p className="vc-error" role="alert">{error}</p>}
  </div>;
}
