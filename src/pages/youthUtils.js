import {isYouthMember} from "./clanoviUtils.js";
import {memberIds,memberTimeMap,eventDuration} from "./dogadajiUtils.js";
export function youthIdsForSave(ids,members,previous){
  const current=new Set(members.filter(isYouthMember).map(m=>m.id));
  const hasSnapshot=Array.isArray(previous?.clanoviPodmlatka)&&!["activity","intervention"].includes(previous?.vrstaDogadaja);
  const historical=new Set(hasSnapshot?previous.clanoviPodmlatka:[]);
  const oldIds=new Set(previous?memberIds(previous):[]);
  return [...new Set(ids)].filter(id=>historical.has(id)||((!hasSnapshot||!oldIds.has(id))&&current.has(id)));
}
export function eventYouthIds(event,members){
  const ids=new Set(memberIds(event));
  return Array.isArray(event.clanoviPodmlatka)?[...new Set(event.clanoviPodmlatka)].filter(id=>ids.has(id)):youthIdsForSave([...ids],members);
}
export function youthSummary(events,members){
  const byId=new Map(members.map(m=>[m.id,m]));
  const make=id=>{const m=byId.get(id);return {id,name:m?[m.ime,m.prezime].filter(Boolean).join(" "):"Član nije u evidenciji",role:m?.uloga||"",current:!!m&&isYouthMember(m),events:0,minutes:0,withoutTime:0};};
  const people=new Map(members.filter(isYouthMember).map(m=>[m.id,make(m.id)]));
  const totals={activities:0,currentMembers:people.size,participations:0,minutes:0,withoutTime:0,eventMinutes:0};
  for(const event of events){
    totals.activities++;totals.eventMinutes+=eventDuration(event);
    const times=memberTimeMap(event);
    for(const id of eventYouthIds(event,members)){
      if(!people.has(id))people.set(id,make(id));
      const p=people.get(id);p.events++;totals.participations++;
      if(times.has(id)){p.minutes+=times.get(id);totals.minutes+=times.get(id);}
      else{p.withoutTime++;totals.withoutTime++;}
    }
  }
  return {totals,people:[...people.values()].sort((a,b)=>Number(b.current)-Number(a.current)||b.events-a.events||a.name.localeCompare(b.name,"hr"))};
}
