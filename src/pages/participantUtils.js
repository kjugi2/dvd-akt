import {compareMembersByName,isYouthMember,membershipGroup} from "./clanoviUtils.js";
import {eventDate,memberIds,foldText} from "./dogadajiUtils.js";

// Broji prošla evidentirana sudjelovanja (svaki događaj jednom po članu).
// Nema procjene trajanja niti rangiranja prema unaprijed planiranim aktivnostima.
export function participationCounts(events=[],now=new Date(),excludedId=""){
  const counts=new Map(),seen=new Set();
  for(const event of events){
    if(excludedId&&event.id===excludedId||event.id&&seen.has(event.id))continue;
    const start=eventDate(event.pocetak),end=eventDate(event.kraj);
    if(!start||start>now||end&&(end<start||end>now))continue;
    if(event.id)seen.add(event.id);
    for(const id of memberIds(event))counts.set(id,(counts.get(id)||0)+1);
  }
  return counts;
}
const groups=[["operational","Operativni"],["nonoperational","Neoperativni"],["youth","Podmladak / mladež"]];
export function participantGroups(members=[],{query="",group="activity",showOtherMembers=false,selectedIds=[],sort="activity",counts=new Map()}={}){
  const needle=foldText(query),selected=new Set(selectedIds);
  const items=members.filter(c=>selected.has(c.id)||(group==="youth"?isYouthMember(c)||showOtherMembers:!isYouthMember(c)||(group!=="intervention"&&showOtherMembers)))
    .filter(c=>foldText([c.ime,c.prezime].join(" ")).includes(needle)||foldText([c.prezime,c.ime].join(" ")).includes(needle))
    .sort((a,b)=>(sort==="activity"?(counts.get(b.id)||0)-(counts.get(a.id)||0):0)||compareMembersByName(a,b));
  return (group==="youth"?[groups[2],groups[0],groups[1]]:groups).map(([id,label])=>({id,label,members:items.filter(c=>membershipGroup(c)===id)})).filter(g=>g.members.length);
}
