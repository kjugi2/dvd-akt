import {collection,doc,getDocFromServer,getDocsFromServer,query,where,runTransaction,serverTimestamp} from "firebase/firestore";
import {currentTrip} from "../pages/operativaUtils.js";
import {MILEAGE,MAINTENANCE,ledgerState,ledgerSummary,validateMileage,operationalMileage} from "../pages/vehicleLedgerUtils.js";

const conflict="VEHICLE_LEDGER_CHANGED";
export function createVehicleLedgerService(db){
  async function mutate(orgId,module,vehicleId,id,payload,action,prior){
    if(!orgId||!vehicleId||![MILEAGE,MAINTENANCE].includes(module)||!["create","update","delete"].includes(action))throw Error("Neispravna evidencija.");
    const records=collection(db,"orgs",orgId,module),state=doc(db,"orgs",orgId,ledgerState(module),vehicleId),vehicle=doc(db,"orgs",orgId,"vozila",vehicleId);
    const record=action==="create"?doc(records):doc(records,id);
    for(let i=0;i<5;i++){
      const before=await getDocFromServer(state);
      const snap=await getDocsFromServer(query(records,where("vehicleId","==",vehicleId)));
      if(before.metadata.hasPendingWrites||snap.metadata.hasPendingWrites)throw Error("Pričekaj sinkronizaciju podataka.");
      const version=before.data()?.version||0,rows=snap.docs.map(d=>({...d.data(),id:d.id}));
      const old=rows.find(r=>r.id===record.id);
      if(action!=="create"&&(!old||!prior||!(old.updatedAt?.isEqual?.(prior.updatedAt))))throw Error("Zapis je izmijenjen ili obrisan. Ponovno otvori evidenciju.");
      const next=action==="delete"?rows.filter(r=>r.id!==record.id):[...rows.filter(r=>r.id!==record.id),{...payload,id:record.id}];
      if(module===MILEAGE)validateMileage(next);
      const summary=ledgerSummary(module,next);
      try{
        await runTransaction(db,async tx=>{
          const [current,car,row]=await Promise.all([tx.get(state),tx.get(vehicle),tx.get(record)]);
          if((current.data()?.version||0)!==version)throw Error(conflict);
          if(!car.exists())throw Error("Vozilo više ne postoji.");
          if(module===MILEAGE&&action!=="delete"){
            const active=currentTrip(car.data());
            if(active)throw Error("Vozilo ima otvoren izlazak. Najprije evidentiraj povratak.");
            const imported=operationalMileage({...car.data(),id:vehicleId});
            if(imported.some(t=>t.date===payload.date&&t.fromKm===payload.fromKm&&t.toKm===payload.toKm))
              throw Error("Ta vožnja već je evidentirana kroz Izlazak vozila.");
            if(imported.some(t=>payload.fromKm<t.toKm&&payload.toKm>t.fromKm||
              payload.date<t.date&&payload.toKm>t.fromKm||payload.date>t.date&&payload.fromKm<t.toKm))
              throw Error("Kilometraža se preklapa s evidentiranim izlaskom vozila.");
          }
          if(action==="create"&&row.exists()||action!=="create"&&(!row.exists()||!row.data().updatedAt?.isEqual?.(prior.updatedAt)))throw Error("Zapis je u međuvremenu izmijenjen.");
          if(action==="delete")tx.delete(record);
          else if(action==="create")tx.set(record,{...payload,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
          else tx.update(record,{...payload,updatedAt:serverTimestamp()});
          tx.set(state,{...summary,version:version+1,lastChangeId:record.id,action,updatedAt:serverTimestamp()});
        });
        return record.id;
      }catch(e){if(e.message!==conflict||i===4)throw e.message===conflict?Error("Evidencija je izmijenjena. Pokušaj ponovno."):e;}
    }
  }
  return {
    create:(org,module,payload)=>mutate(org,module,payload.vehicleId,"",payload,"create"),
    update:(org,module,prior,payload)=>mutate(org,module,prior.vehicleId,prior.id,payload,"update",prior),
    remove:(org,module,prior)=>mutate(org,module,prior.vehicleId,prior.id,null,"delete",prior),
  };
}
