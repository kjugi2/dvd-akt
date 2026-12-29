import {createHash} from "node:crypto";
import {getFirestore,FieldValue} from "firebase-admin/firestore";
import {onSchedule} from "firebase-functions/v2/scheduler";
import {onDocumentWritten} from "firebase-functions/v2/firestore";
import {operationalChanges,normalizeRouting,selectedRecipient,deadlineChanges} from "./operationalNoticeUtils.js";
import {validMembership,zagrebDay,readOrgIndex} from "./pushNotifications.js";
const hash=value=>createHash("sha256").update(String(value)).digest("hex");
// Persist a generic receipt per recipient. Only server-side code can create these receipts.
export const routeFireTrackOperationalNotice=onDocumentWritten({region:"europe-west1",maxInstances:3,retry:true,document:"orgs/{orgId}/{module}/{id}"},async event=>{
 const {orgId,module,id}=event.params;
 const before=event.data?.before.data(),after=event.data?.after.data();
 const changes=operationalChanges(module,id,before,after);
 if(changes.length&&["dogadaji","kalendar"].includes(module)){const org=(await getFirestore().collection("orgs").doc(orgId).get()).data();if(org?.orgType==="youth"&&(module==="dogadaji"?(after||before)?.vrstaDogadaja!=="youth":(after||before)?.group!=="youth"))return;}
 if(!changes.length)return;
 await routeChanges(orgId,changes,event.id);
});

async function routeChanges(orgId,changes,eventKey){
 if(!changes.length)return;
 const db=getFirestore(),org=db.collection("orgs").doc(orgId);
 const [orgSnap,members,clans]=await Promise.all([org.get(),org.collection("members").where("active","==",true).get(),org.collection("clanovi").get()]);
 const orgData=orgSnap.data();
 if(!orgData||(orgData.status??"active")!=="active")return;
 if(orgData.orgType==="youth")changes=changes.filter(r=>["events","calendar","members","profile","board","reports"].includes(r.category));
 if(!changes.length)return;
 const people=new Map(clans.docs.map(s=>[s.id,s.data()]));
 const active=[];
 for(const m of members.docs){
  const member=m.data(),email=m.id;
  if(member.email!==email)continue;
  const index=await readOrgIndex(db,email,orgId);
  if(validMembership(index,member,orgData,orgId))active.push({email,member,clan:people.get(member.clanId)||{}});
 }
 const routing=new Map();
 for(const category of new Set(changes.map(r=>r.category))){
  const s=await org.collection("operationalNoticeSettings").doc(category).get();
  const configured=normalizeRouting(category,s.data());
  routing.set(category,orgData.orgType==="youth"?{...configured,commander:false,storekeeper:false}:configured);
 }
 for(const change of changes){
  const settings=routing.get(change.category);
  if(!settings.commander&&!settings.storekeeper&&!settings.accounts.length)continue;
  for(const a of active){
   if(!selectedRecipient(settings,a.member,a.clan))continue;
   const receipt=org.collection("operationalInbox").doc(a.email).collection("items").doc(hash(eventKey+"|"+change.category+"|"+change.key));
   await db.runTransaction(async tx=>{
    const [current,exists]=await Promise.all([tx.get(org),tx.get(receipt)]);
    if(!current.exists||(current.data().status??"active")!=="active"||exists.exists)return;
    tx.create(receipt,{category:change.category,title:change.title,module:change.module,push:settings.push,at:FieldValue.serverTimestamp()});
   });
  }
 }
}


// One scheduled stage per deadline; old/returned loans do not generate recurring spam.
export const remindFireTrackOperationalDeadlines=onSchedule({region:"europe-west1",schedule:"15 8 * * *",timeZone:"Europe/Zagreb",timeoutSeconds:540,maxInstances:1},async()=>{
 const today=zagrebDay(),db=getFirestore();
 const orgs=await db.collection("orgs").get();
 for(const org of orgs.docs){
   if((org.data().status??"active")!=="active"||org.data().orgType==="youth")continue;
   const changes=[];
   for(const module of ["posudbe","clanovi","atesti","vozila"]){
    const records=await org.ref.collection(module).get();
    for(const entry of records.docs)changes.push(...deadlineChanges(module,entry.id,entry.data(),today));
   }
   await routeChanges(org.id,changes,"deadline:"+today);
 }
});
