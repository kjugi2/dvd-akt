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
  if(value.length>40||!/^[+\d\s()./-]*$/.test(value))throw Error("Upiši valjani broj telefona (do 40 znakova).");
  return value;
}
export {durationLabel};
