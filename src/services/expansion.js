import {collection,doc,getDocFromServer,getDocsFromServer,runTransaction,setDoc,serverTimestamp} from "firebase/firestore";
import {scopedRef} from "./orgQueries.js";
import {calendarConflict,eventFromPlan} from "../pages/expansionUtils.js";
export const CALENDAR_LOCK="revision";
export function createExpansionService(db){
 const col=(org,name)=>collection(db,"orgs",org,name);
 const ref=(org,name,id)=>doc(col(org,name),id);
 const audit=(uid,creating)=>({updatedAt:serverTimestamp(),updatedBy:uid,...(creating?{createdAt:serverTimestamp(),createdBy:uid}:{})});
 const unchanged=(old,fresh)=>old&&fresh.exists()&&old.updatedAt?.isEqual(fresh.data().updatedAt);
 async function save(org,name,data,uid,old=null,id=null){
  const r=id?ref(org,name,id):old?ref(org,name,old.id):doc(col(org,name));
  await runTransaction(db,async tx=>{
   const snap=await tx.get(r);
   if(old?!unchanged(old,snap):snap.exists())throw Error("Zapis je izmijenjen. Ponovno otvori obrazac.");
   const values={...data,...audit(uid,!old)};
   if(old)tx.update(r,values);else tx.set(r,values);
  });return r.id;
 }
 async function remove(org,name,old){
  await runTransaction(db,async tx=>{const r=ref(org,name,old.id),s=await tx.get(r);if(!unchanged(old,s))throw Error("Zapis je izmijenjen.");tx.delete(r);});
 }
 const lockRef=org=>ref(org,"kalendarStanje",CALENDAR_LOCK);
 const version=s=>s.exists()?s.data().version:0;
 // Serialize all calendar changes; read public records only. Private rental
 // contact and accounting fields are separate and never returned to calendar viewers.
 async function calendarChange(org,uid,old,kind,operation,payload,convert=null,type){
  const r=old?ref(org,"kalendar",old.id):doc(col(org,"kalendar")),privateRef=ref(org,"najamDoma",r.id),lock=lockRef(org);
  let result;
  for(let i=0;i<5;i++){
   const before=await getDocFromServer(lock),v=version(before);
   const rows=(await getDocsFromServer(scopedRef(col(org,"kalendar"),"kalendar",type))).docs.map(d=>({...d.data(),id:d.id}));
   if(operation==="save"){
    const conflict=calendarConflict(payload.pub,rows,r.id);
    if(conflict)throw Error("Vatrogasni dom je zauzet: "+conflict.title+" ("+conflict.start.replace("T"," ")+" – "+conflict.end.replace("T"," ")+").");
   }
   try{
    await runTransaction(db,async tx=>{
     const fresh=await tx.get(lock),current=await tx.get(r);
     if(version(fresh)!==v)throw Error("CALENDAR_CONFLICT");
     if(old?!unchanged(old,current):current.exists())throw Error("Termin je izmijenjen. Osvježi prikaz.");
     if(old?.eventId)throw Error("Realizirani događaj ostaje povezan s terminom.");
     if(old&&old.kind!==kind)throw Error("Vrsta termina ne može se mijenjati.");
     let details=null,eventRef=null;
     if(kind==="rental"){details=await tx.get(privateRef);if(old&&(!details.exists()))throw Error("Detalji najma nisu dostupni.");if(!old&&details.exists())throw Error("Detalji već postoje.");}
     if(operation==="convert"){eventRef=ref(org,"dogadaji","plan-"+r.id);if((await tx.get(eventRef)).exists())throw Error("Događaj je već evidentiran.");}
     if(operation==="delete"){
       // Preserve history/RSVP integrity: cancellation instead of physical delete.
       tx.update(r,{status:"cancelled",...audit(uid,false)});
     }else if(operation==="convert"){
       tx.set(eventRef,{...convert,createdAt:serverTimestamp()});
       tx.update(r,{status:"completed",eventId:eventRef.id,...audit(uid,false)});
       result=eventRef.id;
     }else{
       if(old)tx.update(r,{...payload.pub,...audit(uid,false)});else tx.set(r,{...payload.pub,...audit(uid,true)});
       if(kind==="rental"){
        if(old)tx.update(privateRef,{...payload.priv,...audit(uid,false)});
        else tx.set(privateRef,{...payload.priv,...audit(uid,true)});
       }
     }
     tx.set(lock,{version:v+1,recordId:r.id,kind,updatedAt:serverTimestamp()});
    });
    return result||r.id;
   }catch(e){if(e.message!=="CALENDAR_CONFLICT"||i===4)throw e;}
  }
 }
 async function rsvp(org,plan,clanId,response,uid){
   if(!clanId||!["yes","no","maybe"].includes(response))throw Error("Račun mora biti povezan s članom.");
   const r=ref(org,"kalendarOdazivi",plan.id+"_"+clanId);
   await setDoc(r,{eventId:plan.id,clanId,response,updatedBy:uid,updatedAt:serverTimestamp()});
 }
 return {save,remove,saveCalendar:(org,uid,old,kind,payload,type)=>calendarChange(org,uid,old,kind,"save",payload,null,type),cancelCalendar:(org,uid,old,type)=>calendarChange(org,uid,old,old.kind,"delete",null,null,type),convertCalendar:(org,uid,old,form,people,type)=>calendarChange(org,uid,old,"activity","convert",null,eventFromPlan(old,form,people),type),rsvp};
}
