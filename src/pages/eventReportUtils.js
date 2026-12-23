import {attendanceRecords} from "./attendanceUtils.js";
import {compareMembers,hasChoice} from "./clanoviUtils.js";
import {durationLabel,memberIds} from "./dogadajiUtils.js";

export const reportMemberName=c=>[c?.ime,c?.prezime].filter(Boolean).join(" ").trim();
export const commanders=members=>(members||[]).filter(c=>hasChoice(c.duznosti,"Zapovjednik")||hasChoice(c.uloga,"Zapovjednik")).filter(c=>reportMemberName(c)).sort(compareMembers);
export function reportPeople(session,members){
  const linked=(members||[]).find(c=>c.id===session?.clanId);
  const chiefs=commanders(members);
  return {reporter:reportMemberName(linked)||session?.fullName||session?.user?.displayName||session?.user?.email||"",commander:chiefs.length===1?reportMemberName(chiefs[0]):"",commanderCount:chiefs.length};
}
export function reportParticipants(event,members=[]){
  const lookup=new Map(members.map(c=>[c.id,c])),records=attendanceRecords(event);
  const ids=memberIds(event).sort((a,b)=>compareMembers(lookup.get(a)||{},lookup.get(b)||{}));
  const recorded=ids.filter(id=>records.has(id));
  return {rows:ids.map(id=>[reportMemberName(lookup.get(id))||"Član nije u evidenciji",records.has(id)?durationLabel(records.get(id).minutes):"Nije evidentirano"]),
    total:ids.length,recorded:recorded.length,minutes:recorded.reduce((n,id)=>n+records.get(id).minutes,0)};
}
export const REPORT_ADDRESS_MAX=240;
export const reportText=value=>String(value??"").trim();
