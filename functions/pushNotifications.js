import {createHash} from "node:crypto";
import {getAuth} from "firebase-admin/auth";
import {getFirestore} from "firebase-admin/firestore";
import {getMessaging} from "firebase-admin/messaging";
import {HttpsError,onCall} from "firebase-functions/v2/https";
import {onDocumentWritten,onDocumentCreated} from "firebase-functions/v2/firestore";
import {onSchedule} from "firebase-functions/v2/scheduler";

const SUPER_UID="GoblP2Am8OgSyZ0ef8AlksH2ed02";
const REGION="europe-west1";
const OPTIONS={region:REGION,maxInstances:3};
const DAY=86400000;
export const CATEGORIES=["tasks","calendar","deadlines","announcements","operational"];
export function cleanPreferences(value){
  return Object.fromEntries(CATEGORIES.map(k=>[k,value?.[k]===true]));
}
export function mayRead(member,key){
  return member?.role==="admin"||(member?.role==="member"&&[1,2,3].includes(member.permissions?.[key]));
}
export function validMembership(index,member,org,orgId){
  return !!org&&(!org.status||org.status==="active")&&index?.active===true&&index.orgId===orgId&&["admin","member"].includes(index.role)&&member?.active===true&&member.role===index.role;
}
export function zagrebDay(now=new Date()){
  const p=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Zagreb",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now).map(x=>[x.type,x.value]));
  return p.year+"-"+p.month+"-"+p.day;
}
export function daysUntil(value,today){
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return Infinity;
  const time=Date.parse(value+"T00:00:00Z");
  return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value?(time-Date.parse(today+"T00:00:00Z"))/DAY:Infinity;
}
const openTask=r=>["Za napraviti","U tijeku"].includes(r?.status);
export function assignedTask(before,after,member){
  return !!member?.clanId&&mayRead(member,"zadaci")&&openTask(after)&&after.assigneeId===member.clanId&&(!openTask(before)||before.assigneeId!==after.assigneeId);
}
export function hasDailyAlert(p,member,rows,today){
  const soon=d=>[0,1].includes(daysUntil(d,today));
  const deadline=d=>[0,1,7,30].includes(daysUntil(d,today));
  return !!(
    p.tasks&&mayRead(member,"zadaci")&&member.clanId&&rows.zadaci.some(r=>openTask(r)&&r.assigneeId===member.clanId&&soon(r.due))||
    p.calendar&&mayRead(member,"kalendar")&&rows.kalendar.some(r=>r.kind==="activity"&&["planned","confirmed"].includes(r.status)&&soon(r.start?.slice?.(0,10)))||
    p.deadlines&&(
      mayRead(member,"clanovi")&&rows.clanovi.some(r=>deadline(r.lijecnicki))||
      mayRead(member,"atesti")&&rows.atesti.some(r=>deadline(r.vrijediDoYMD))||
      mayRead(member,"vozila")&&rows.vozila.some(r=>deadline(r.registracijaVrijediDo)||deadline(r.sljedeciServis))
    )
  );
}
const hash=v=>createHash("sha256").update(v).digest("hex");
const db=()=>getFirestore();
function deviceRef(token){
  if(typeof token!=="string"||token.length<30||token.length>4096||/\s/.test(token))throw new HttpsError("invalid-argument","Nevaljan uređaj.");
  return db().collection("pushDevices").doc(hash(token));
}
// A scoped index is authoritative; inactive scoped grants never fall back to legacy.
export async function readOrgIndex(db,email,orgId){
  const root=db.collection("userIndex").doc(email);
  const scoped=await root.collection("orgMemberships").doc(orgId).get();
  return scoped.exists?scoped.data():(await root.get()).data();
}
async function membership(uid,expectedOrg){
  if(!uid||uid===SUPER_UID)return null;
  let user;
  try{user=await getAuth().getUser(uid);}catch(e){if(e.code==="auth/user-not-found")return null;throw e;}
  if(user.disabled||!user.emailVerified||!user.email)return null;
  const email=user.email.toLowerCase(),store=db();
  // Legacy clients that do not send an orgId are limited to their former single DVD.
  const orgId=expectedOrg??(await store.doc("userIndex/"+email).get()).data()?.orgId;
  if(typeof orgId!=="string"||!orgId.length||orgId.length>150||orgId.includes("/"))return null;
  const index=await readOrgIndex(store,email,orgId),org=store.collection("orgs").doc(orgId);
  const [m,o,settings]=await Promise.all([org.collection("members").doc(email).get(),org.get(),org.collection("postavkeDrustva").doc("main").get()]);
  return validMembership(index,m.data(),o.data(),orgId)?{orgId,email,member:m.data(),pushEnabled:settings.data()?.pushEnabled!==false}:null;
}
async function caller(request){
  if(!request.auth?.token.email_verified)throw new HttpsError("unauthenticated","Potvrdi e-mail i prijavi se.");
  const access=await membership(request.auth.uid,request.data?.orgId);
  if(!access)throw new HttpsError("permission-denied","Društvo nije dostupno.");
  return access;
}
export const setFireTrackPushDevice=onCall(OPTIONS,async req=>{
  const access=await caller(req),ref=deviceRef(req.data?.token),preferences=cleanPreferences(req.data?.preferences);
  if(!Object.values(preferences).some(Boolean))throw new HttpsError("invalid-argument","Odaberi vrstu obavijesti.");
  const uid=req.auth.uid,now=Date.now();
  await db().runTransaction(async tx=>{
    const old=(await tx.get(ref)).data();
    const existing=await tx.get(db().collection("pushDevices").where("uid","==",uid).limit(11));
    if(existing.size>=10&&!existing.docs.some(s=>s.id===ref.id))throw new HttpsError("resource-exhausted","Dostignut je broj uređaja. Isključi obavijesti na drugom uređaju.");
    tx.set(ref,{uid,orgId:access.orgId,token:req.data.token,preferences,expiresAt:now+60*DAY,lastTestAt:old?.uid===uid?old.lastTestAt||0:0,lastDaily:old?.uid===uid&&old.orgId===access.orgId?old.lastDaily||"":"",lastAssignment:old?.uid===uid&&old.orgId===access.orgId?old.lastAssignment||0:0,lastBoardAt:old?.uid===uid&&old.orgId===access.orgId?old.lastBoardAt||0:0,lastBoardId:old?.uid===uid&&old.orgId===access.orgId?old.lastBoardId||"":""});
  });
  return {ok:true};
});
export const removeFireTrackPushDevice=onCall(OPTIONS,async req=>{
  if(!req.auth)throw new HttpsError("unauthenticated","Prijavi se.");
  const ref=deviceRef(req.data?.token);
  await db().runTransaction(async tx=>{const s=await tx.get(ref);if(s.data()?.uid===req.auth.uid)tx.delete(ref);});
  return {ok:true};
});
export function messageFor(token,tag="firetrack-notice",orgId){
  return {token,notification:{title:"FireTrack",body:"Imaš novu obavijest. Otvori FireTrack."},webpush:{headers:{TTL:"3600"},notification:{icon:"/icons/firetrack-192.png",tag},fcmOptions:{link:"https://firetrack-hr.web.app/#"+(orgId?"/app/"+encodeURIComponent(orgId)+"/obavijesti":"/obavijesti")}}};
}
async function deliver(ref,device,tag){
  try{await getMessaging().send(messageFor(device.token,tag,device.orgId));return true;}
  catch(e){
    if(["messaging/registration-token-not-registered","messaging/invalid-registration-token"].includes(e.code)){
      await db().runTransaction(async tx=>{const s=await tx.get(ref);if(s.data()?.token===device.token&&s.data()?.uid===device.uid)tx.delete(ref);});
    }
    return false;
  }
}
async function claim(ref,device,field,value,eligible){
  return db().runTransaction(async tx=>{
    const s=await tx.get(ref),d=s.data();
    if(!d||d.uid!==device.uid||d.orgId!==device.orgId||d.expiresAt<=Date.now()||!eligible(d))return null;
    tx.update(ref,{[field]:value});return d;
  });
}
export const testFireTrackPushDevice=onCall(OPTIONS,async req=>{
  const access=await caller(req),ref=deviceRef(req.data?.token),now=Date.now();
  if(!access.pushEnabled)throw new HttpsError("failed-precondition","Društvo je isključilo push obavijesti.");
  const d=await claim(ref,{uid:req.auth.uid,orgId:access.orgId},"lastTestAt",now,x=>now-(x.lastTestAt||0)>=60000);
  if(!d)throw new HttpsError("failed-precondition","Uređaj nije aktivan ili pričekaj minutu prije ponovnog testa.");
  if(!await deliver(ref,d))throw new HttpsError("unavailable","Slanje nije uspjelo. Ponovno uključi obavijesti.");
  return {ok:true};
});
export const notifyFireTrackTask=onDocumentWritten({...OPTIONS,document:"orgs/{orgId}/zadaci/{id}"},async event=>{
  const before=event.data?.before.data(),after=event.data?.after.data(),orgId=event.params.orgId;
  if((await db().doc("orgs/"+orgId).get()).data()?.orgType==="youth")return;
  if(!after?.assigneeId||!openTask(after)||openTask(before)&&before.assigneeId===after.assigneeId)return;
  // Check the present document, not a delayed trigger for a now-reassigned task.
  const current=(await db().doc("orgs/"+orgId+"/zadaci/"+event.params.id).get()).data();
  if(!openTask(current)||current.assigneeId!==after.assigneeId)return;
  const devices=await db().collection("pushDevices").where("orgId","==",orgId).get(),now=Date.now();
  for(const s of devices.docs){
    const d=s.data();if(d.expiresAt<=now||!d.preferences?.tasks)continue;
    const a=await membership(d.uid,orgId);if(!a||!a.pushEnabled||!assignedTask(before,current,a.member))continue;
    const claimed=await claim(s.ref,d,"lastAssignment",now,x=>x.preferences?.tasks&&now-(x.lastAssignment||0)>=300000);
    if(claimed)await deliver(s.ref,claimed);
  }
});
export const remindFireTrackDaily=onSchedule({...OPTIONS,schedule:"0 8 * * *",timeZone:"Europe/Zagreb",timeoutSeconds:540,maxInstances:1},async()=>{
  const now=Date.now(),today=zagrebDay(),devices=await db().collection("pushDevices").get(),groups=new Map();
  for(const s of devices.docs){
    const d=s.data();
    if(d.expiresAt<=now){await db().runTransaction(async tx=>{const fresh=await tx.get(s.ref);if(fresh.data()?.expiresAt<=now)tx.delete(s.ref);});continue;}
    if(d.lastDaily===today)continue;
    if(!groups.has(d.orgId))groups.set(d.orgId,[]);
    groups.get(d.orgId).push(s);
  }
  for(const [orgId,list] of groups){
    const org=db().collection("orgs").doc(orgId);
    const orgData=(await org.get()).data();if(!orgData||(orgData.status??"active")!=="active")continue;
    const rows={};const keys=["zadaci","kalendar","clanovi","atesti","vozila"];
    // Load only modules needed by at least one currently authorized subscriber.
    const active=[];
    for(const s of list){const a=await membership(s.data().uid,orgId);if(a?.pushEnabled)active.push([s,a.member]);}
    for(const key of keys){
      const pref=key==="zadaci"?"tasks":key==="kalendar"?"calendar":"deadlines";
      if(orgData.orgType==="youth"&&key!=="kalendar"){rows[key]=[];continue;}
      rows[key]=active.some(([s,m])=>s.data().preferences?.[pref]&&mayRead(m,key))?(await org.collection(key).get()).docs.map(s=>s.data()):[];
      if(orgData.orgType==="youth"&&key==="kalendar")rows[key]=rows[key].filter(r=>r.group==="youth");
    }
    for(const [s,member] of active){
      const d=s.data();if(!hasDailyAlert(d.preferences||{},member,rows,today))continue;
      const claimed=await claim(s.ref,d,"lastDaily",today,x=>x.lastDaily!==today&&hasDailyAlert(x.preferences||{},member,rows,today));
      if(claimed)await deliver(s.ref,claimed);
    }
  }
});

// Publish only new board posts; edits and archive restoration are in-app only.
export const shouldNotifyBoard=(before,after,member)=>!before&&after?.notify===true&&after.archived===false&&mayRead(member,"oglasnaPloca");
export const notifyFireTrackAnnouncement=onDocumentWritten({...OPTIONS,document:"orgs/{orgId}/oglasnaPloca/{id}"},async event=>{
  const before=event.data?.before.data(),after=event.data?.after.data(),{orgId,id}=event.params;
  if(before||!after?.notify||after.archived)return;
  const current=(await db().doc("orgs/"+orgId+"/oglasnaPloca/"+id).get()).data();
  if(!current||current.archived||!current.notify)return;
  const devices=await db().collection("pushDevices").where("orgId","==",orgId).get(),now=Date.now();
  for(const s of devices.docs){
    const d=s.data();if(d.expiresAt<=now||!d.preferences?.announcements)continue;
    const a=await membership(d.uid,orgId);
    if(!a?.pushEnabled||!shouldNotifyBoard(before,current,a.member))continue;
    // At-least-once trigger, one best-effort dispatch per post/device and a short spam guard.
    const claimed=await db().runTransaction(async tx=>{
      const fresh=(await tx.get(s.ref)).data(),post=(await tx.get(db().doc("orgs/"+orgId+"/oglasnaPloca/"+id))).data();
      if(!fresh||fresh.uid!==d.uid||fresh.orgId!==orgId||fresh.expiresAt<=now||!fresh.preferences?.announcements||fresh.lastBoardId===id||now-(fresh.lastBoardAt||0)<60000||!post||post.archived||!post.notify)return null;
      tx.update(s.ref,{lastBoardId:id,lastBoardAt:now});return fresh;
    });
    if(claimed)await deliver(s.ref,claimed);
  }
});


// An immutable routed receipt produces at most one best-effort push per enabled device.
// A generic push contains no names, equipment identifiers or operational details.
export const notifyFireTrackOperationalInbox=onDocumentCreated({...OPTIONS,retry:true,document:"orgs/{orgId}/operationalInbox/{email}/items/{id}"},async event=>{
  const {orgId,email}=event.params,notice=event.data?.data();
  if(!notice?.push)return;
  let user;
  try{user=await getAuth().getUserByEmail(email);}catch(e){if(e.code==="auth/user-not-found")return;throw e;}
  const a=await membership(user.uid,orgId);
  if(!a?.pushEnabled||a.email!==email)return;
  const devices=await db().collection("pushDevices").where("uid","==",user.uid).get();
  for(const s of devices.docs){
    const d=s.data();if(d.orgId!==orgId||!d.preferences?.operational||d.expiresAt<=Date.now())continue;
    const dispatch=event.data.ref.collection("dispatch").doc(s.id);
    // Transaction rechecks the token ownership and opt-in at dispatch time.
    const claimed=await db().runTransaction(async tx=>{
      const [previous,fresh]=await Promise.all([tx.get(dispatch),tx.get(s.ref)]);
      const device=fresh.data();
      if(previous.exists||!device||device.uid!==user.uid||device.orgId!==orgId||!device.preferences?.operational||device.expiresAt<=Date.now())return null;
      tx.create(dispatch,{at:Date.now()});return device;
    });
    if(claimed)await deliver(s.ref,claimed,"firetrack-"+event.params.id.slice(0,24));
  }
});
