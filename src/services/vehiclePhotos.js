import {collection,doc,getDocFromServer,runTransaction,serverTimestamp,writeBatch} from "firebase/firestore";
import {photoRef,validatePhotos} from "./interventionPhotos.js";
import {currentFault,currentTrip,vehicleFaultStatus} from "../pages/operativaUtils.js";
import {sameBookValue} from "./evidencijeCore.js";

const vehicleRef=(db,org,id)=>doc(db,"orgs",org,"vozila",id);
export async function loadVehiclePhoto(db,org,vehicle){
  if(!vehicle?.voziloFotoId)return null;
  const snapshot=await getDocFromServer(photoRef(vehicleRef(db,org,vehicle.id)));
  const images=validatePhotos(snapshot.data()?.images);
  if(images.length!==1||images[0].id!==vehicle.voziloFotoId)throw Error("Fotografija vozila nije dostupna. Osvježi prikaz.");
  return images[0];
}
// photo=undefined: leave the current photo untouched. null: explicitly remove it.
export async function saveVehicleInDb(db,org,original,payload,photo){
  if(!org)throw Error("Društvo nije dostupno.");
  if(photo)validatePhotos([photo]);
  // The marker is controlled only by this service, not by arbitrary form fields.
  const values={...payload};delete values.voziloFotoId;
  if(!original?.id){
    const ref=doc(collection(db,"orgs",org,"vozila")),batch=writeBatch(db);
    batch.set(ref,{...values,...(photo?{voziloFotoId:photo.id}:{}),createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
    if(photo)batch.set(photoRef(ref),{images:[photo],updatedAt:serverTimestamp()});
    await batch.commit();return ref.id;
  }
  const ref=vehicleRef(db,org,original.id);
  await runTransaction(db,async tx=>{
    const snap=await tx.get(ref);if(!snap.exists())throw Error("Vozilo više ne postoji.");
    const row=snap.data();
    if(currentFault(row)&&values.status!==row.status)throw Error("Vozilo ima otvoren kvar. Evidentiraj popravak prije promjene statusa.");
    if(vehicleFaultStatus(row)!==vehicleFaultStatus({...row,...values}))throw Error("Promjenu neispravnosti evidentiraj kroz prijavu kvara ili popravka.");
    if(currentTrip(row)&&String(values.kilometraza??"")!==String(row.kilometraza??""))throw Error("Kilometražu ažuriraj pri povratku vozila.");
    if(!sameBookValue(row.updatedAt??null,original.updatedAt??null)||String(row.voziloFotoId||"")!==String(original.voziloFotoId||""))throw Error("Vozilo je u međuvremenu izmijenjeno. Ponovno otvori uređivanje.");
    if(photo!==undefined){
      if(photo)tx.set(photoRef(ref),{images:[photo],updatedAt:serverTimestamp()});
      else if(row.voziloFotoId)tx.delete(photoRef(ref));
      values.voziloFotoId=photo?.id||"";
    }
    tx.update(ref,{...values,updatedAt:serverTimestamp()});
  });
  return original.id;
}
export async function deleteVehicleInDb(db,org,id){
  const ref=vehicleRef(db,org,id);
  await runTransaction(db,async tx=>{
    const snap=await tx.get(ref);if(!snap.exists())throw Error("Vozilo više ne postoji.");
    if(snap.data().operativniIzlasci?.length||snap.data().operativniKvarovi?.length)throw Error("Vozilo ima operativnu povijest.");
    if(snap.data().voziloFotoId)tx.delete(photoRef(ref));
    tx.delete(ref);
  });
}
