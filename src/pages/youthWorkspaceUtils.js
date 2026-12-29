import {YOUTH_MEMBER_ROLES,YOUTH_ACTIVITY_TYPES,isMentor} from "./orgMode.js";
import {isYouthMember,compareMembers,normalizeMemberDate} from "./clanoviUtils.js";
import {memberIds,memberTimeMap,eventDate} from "./dogadajiUtils.js";
import {defaultAttendance} from "./attendanceUtils.js";
import {descriptionPayload,descriptionDraft} from "./descriptionUtils.js";
import {timeRange} from "./expansionUtils.js";
import {profilePhone} from "./profileUtils.js";
export const youthPeople=rows=>rows.filter(r=>isYouthMember(r)||isMentor(r)).sort(compareMembers);
export const youthKind=event=>YOUTH_ACTIVITY_TYPES.includes(event?.aktivnostNaziv)?event.aktivnostNaziv:"Ostalo";
export const isYouthRecord=event=>event?.vrstaDogadaja==="youth";
export const youthEvents=rows=>rows.filter(isYouthRecord).sort((a,b)=>(eventDate(b.pocetak)?.getTime()||0)-(eventDate(a.pocetak)?.getTime()||0));
const clean=(value,max=180)=>String(value??"").trim().slice(0,max);
export function youthMemberPayload(form){
 const role=form.uloga;
 if(!YOUTH_MEMBER_ROLES.includes(role)||!clean(form.ime)||!clean(form.prezime))throw Error("Unesi ime, prezime i vrstu članstva.");
 const datumRodenja=normalizeMemberDate(form.datumRodenja);
 if(form.datumRodenja&&!datumRodenja)throw Error("Provjeri datum rođenja.");
 const email=clean(form.email,160),emailRoditelja=clean(form.emailRoditelja,160);
 if([email,emailRoditelja].some(v=>v&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)))throw Error("Provjeri e-mail adresu.");
 const mentor=isMentor(form);
 return {ime:clean(form.ime,80),prezime:clean(form.prezime,80),uloga:role,datumRodenja,telefon:profilePhone(form.telefon),email,imeRoditelja:mentor?"":clean(form.imeRoditelja),telefonRoditelja:mentor?"":profilePhone(form.telefonRoditelja),emailRoditelja:mentor?"":emailRoditelja};
}
const localInput=value=>{const d=eventDate(value);return d?new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16):"";};
export const youthEventDraft=(old={},competition=false)=>({naziv:old.naziv||"",kind:old.id?youthKind(old):competition?"Natjecanje":"Vježba",start:localInput(old.pocetak),end:localInput(old.kraj),location:old.lokacija||"",address:old.adresa||"",leader:old.voditelj||"",description:descriptionDraft(old),memberIds:memberIds(old),team:old.ekipa||"",place:old.plasman||"",result:old.rezultat||""});
export function youthEventPayload(form,people,original=null){
 if(!clean(form.naziv)||!YOUTH_ACTIVITY_TYPES.includes(form.kind))throw Error("Unesi naziv i vrstu aktivnosti.");
 const {start,end}=timeRange(form.start,form.end),a=new Date(start),b=new Date(end);
 const ids=[...new Set(form.memberIds||[])],allowed=new Set(youthPeople(people).map(p=>p.id));
 // Sačuvaj povijesnog sudionika koji je naknadno uklonjen iz evidencije.
 const historical=new Set(memberIds(original||{}));
 if(ids.some(id=>!allowed.has(id)&&!historical.has(id)))throw Error("Provjeri sudionike.");
 const childIds=new Set(people.filter(isYouthMember).map(p=>p.id));
 const previousYouth=new Set(original?.clanoviPodmlatka||[]);
 return {naziv:clean(form.naziv),vrstaDogadaja:"youth",vrstaDogadajaVersion:2,pocetak:a.toISOString(),kraj:b.toISOString(),lokacija:clean(form.location),adresa:clean(form.address),voditelj:clean(form.leader),...descriptionPayload(clean(form.description,5000)),aktivnostKategorijaId:"",aktivnostKategorijaNaziv:"Podmladak i mladež",aktivnostId:"",aktivnostNaziv:form.kind,tip:form.kind,clanovi:ids,clanoviPodmlatka:ids.filter(id=>previousYouth.has(id)||childIds.has(id)),clanSudjelovanje:defaultAttendance(original,ids,a,b,true),vozila:[],oprema:[],ekipa:form.kind==="Natjecanje"?clean(form.team):"",plasman:form.kind==="Natjecanje"?clean(form.place,80):"",rezultat:form.kind==="Natjecanje"?clean(form.result,240):""};
}
export function youthAttendance(events,people){
 const result=new Map(youthPeople(people).map(p=>[p.id,{id:p.id,name:[p.ime,p.prezime].filter(Boolean).join(" "),role:p.uloga,events:0,minutes:0,withoutTime:0}]));
 for(const e of youthEvents(events)){const times=memberTimeMap(e);for(const id of memberIds(e)){const r=result.get(id);if(!r)continue;r.events++;if(times.has(id))r.minutes+=times.get(id);else r.withoutTime++;}}
 return [...result.values()].sort((a,b)=>b.events-a.events||a.name.localeCompare(b.name,"hr"));
}
