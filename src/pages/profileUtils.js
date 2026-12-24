import {memberIds,memberTimeMap,durationLabel} from "./dogadajiUtils.js";
import {selectEvents} from "./insightsUtils.js";
import {activeLoan,loanQuantity} from "./evidencijaUtils.js";
export function personalStatistics(events,clanId,year,now=new Date()){
  if(!clanId)return null;
  const period=year?{from:year+"-01-01",to:year+"-12-31"}:{};
  const rows=selectEvents(events,period,[],[],now).selected.filter(e=>memberIds(e).includes(clanId));
  let minutes=0,withoutTime=0;
  for(const row of rows){const t=memberTimeMap(row);if(t.has(clanId))minutes+=t.get(clanId);else withoutTime++;}
  return {events:rows.length,interventions:rows.filter(e=>e._kind==="intervention").length,training:rows.filter(e=>e._kind==="training").length,minutes,withoutTime,rows};
}
export function ownAssignments(rows,clanId){
  return clanId?rows.filter(r=>r.clanId===clanId&&activeLoan(r)&&loanQuantity(r)>0):[];
}
export function profilePhone(raw){
  const value=String(raw??"").trim();
  if(value.length>40||!/^[+\d ()./-]*$/.test(value))throw Error("Upiši valjani broj telefona (do 40 znakova).");
  return value;
}
export {durationLabel};

// Contact email is separate from the verified Firebase login and membership index.
export const PROFILE_CONTACT_KEYS=["telefon","email","adresa"];
export const PROFILE_LABELS={telefon:"Broj telefona",email:"Kontaktni e-mail",adresa:"Adresa",photo:"Profilna fotografija"};
export function profileContact(value={}){
  return Object.fromEntries(PROFILE_CONTACT_KEYS.map(k=>[k,String(value[k]??"")]));
}
export function cleanProfileContact(value){
  const result=profileContact(value);
  for(const key of PROFILE_CONTACT_KEYS)result[key]=result[key].trim();
  result.telefon=profilePhone(result.telefon);
  if(result.email.length>160||result.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email))throw Error("Provjeri kontaktni e-mail.");
  if(result.adresa.length>180)throw Error("Adresa može imati najviše 180 znakova.");
  return result;
}
export function changedProfileContact(original,value){
  const clean=cleanProfileContact(value),before=profileContact(original);
  return Object.fromEntries(PROFILE_CONTACT_KEYS.filter(k=>before[k]!==clean[k]).map(k=>[k,clean[k]]));
}
export function validAvatar(value){
  return typeof value==="string"&&value.length<=100000&&(value===""||/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value));
}
