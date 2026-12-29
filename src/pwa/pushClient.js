import {getApp} from "firebase/app";
import {getFunctions,httpsCallable} from "firebase/functions";
import {auth} from "../lib/firebase";
import {registerWorker} from "./PwaProvider";
const KEY="ft-push-device-v1";
export const categories={tasks:"Moji zadaci",calendar:"Buduće aktivnosti",deadlines:"Liječnički, atesti i rokovi vozila",announcements:"Oglasna ploča društva",operational:"Operativne obavijesti"};
const vapid=import.meta.env.VITE_FIREBASE_VAPID_KEY;
export const configured=!!vapid&&import.meta.env.PROD;
export function savedPush(uid){
  try{const p=JSON.parse(localStorage.getItem(KEY));return p?.uid===uid?p.preferences:null;}catch{return null;}
}
function save(uid,preferences,token){
  if(preferences)localStorage.setItem(KEY,JSON.stringify({uid,preferences,token}));
  else localStorage.removeItem(KEY);
  window.dispatchEvent(new Event("ft-push-changed"));
}
async function context(){
  if(!configured||!window.isSecureContext||!("Notification" in window)||!("serviceWorker" in navigator))throw Error("Obavijesti nisu dostupne u ovom pregledniku.");
  const sdk=await import("firebase/messaging");
  if(!await sdk.isSupported())throw Error("Ovaj preglednik ne podržava obavijesti.");
  const registered=await registerWorker();if(!registered)throw Error("Aplikacija još nije spremna.");
  // A new installation may take a moment to activate.
  const reg=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error("Osvježi FireTrack i pokušaj ponovno.")),12000))]);
  if(!reg.active||reg.active.scriptURL!==new URL("/sw.js",location.origin).href)throw Error("Ažuriraj FireTrack.");
  return {sdk,reg,messaging:sdk.getMessaging(getApp())};
}
const call=(name,data)=>httpsCallable(getFunctions(getApp(),"europe-west1"),name)(data);
async function tokenContext(){
  const c=await context();return {...c,token:await c.sdk.getToken(c.messaging,{vapidKey:vapid,serviceWorkerRegistration:c.reg})};
}
// Serialize token updates so rapid organization switches cannot finish out of order.
let pushQueue=Promise.resolve();
export function enablePush(uid,preferences,options={}){
  const run=()=>enablePushNow(uid,preferences,options);
  const result=pushQueue.then(run,run);pushQueue=result.catch(()=>{});return result;
}
async function enablePushNow(uid,preferences,{ask=false,orgId,isCurrent=()=>true}={}){
  if(!isCurrent())return;
  if(ask&&"Notification" in window&&Notification.permission!=="granted"&&await Notification.requestPermission()!=="granted")throw Error("Dopusti obavijesti u postavkama preglednika.");
  if(!("Notification" in window)||Notification.permission!=="granted")throw Error("Obavijesti nisu dopuštene.");
  const old=savedPush(uid),c=await tokenContext();
  if(auth.currentUser?.uid!==uid)throw Error("Račun se promijenio.");
  if(!isCurrent())return;
  try{await call("setFireTrackPushDevice",{token:c.token,preferences,orgId});if(isCurrent())save(uid,preferences,c.token);}
  catch(e){if(!old)await c.sdk.deleteToken(c.messaging).catch(()=>{});throw e;}
}
export async function disablePush(uid){
  await pushQueue;
  if(!savedPush(uid))return;
  if(auth.currentUser?.uid!==uid)throw Error("Račun se promijenio.");
  let token;try{token=JSON.parse(localStorage.getItem(KEY))?.token;}catch{}
  let removed=false;
  try{if(token){await call("removeFireTrackPushDevice",{token});removed=true;}}catch{}
  try{const c=await context();await c.sdk.deleteToken(c.messaging);removed=true;}catch{}
  if(!removed)throw Error("Isključivanje nije uspjelo. Provjeri mrežu.");
  save(uid,null);
}
export async function testPush(uid,orgId){
  const c=await tokenContext();
  if(auth.currentUser?.uid!==uid||!savedPush(uid))throw Error("Prvo uključi obavijesti.");
  await call("testFireTrackPushDevice",{token:c.token,orgId});
}
export async function foregroundPush(uid,orgId){
  const c=await context();
  return c.sdk.onMessage(c.messaging,()=>{
    if(auth.currentUser?.uid===uid&&savedPush(uid)&&Notification.permission==="granted")void c.reg.showNotification("FireTrack",{body:"Imaš novu obavijest. Otvori FireTrack.",icon:"/icons/firetrack-192.png",tag:"firetrack-notice",data:{firetrackCenter:true,orgId}}).catch(()=>{});
  });
}
