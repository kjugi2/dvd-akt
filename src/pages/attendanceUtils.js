import {eventDate,memberIds,parseMemberTime} from "./dogadajiUtils.js";

export function formatAttendanceMinutes(minutes) {
  const n=Math.max(0,Math.round(Number(minutes)||0));
  return Math.floor(n/60)+":"+String(n%60).padStart(2,"0");
}

export function attendanceRecords(event={}) {
  const records=new Map();
  for(const row of Array.isArray(event.clanSudjelovanje)?event.clanSudjelovanje:[]) {
    if(!row?.id||row.minutes==null||row.minutes==="")continue;
    const minutes=Number(row.minutes);
    if(Number.isFinite(minutes)&&minutes>=0)records.set(row.id,{...row,minutes});
  }
  return records;
}

export function attendanceRange(start,end) {
  const a=eventDate(start),b=eventDate(end);
  if(!a||!b||b<a)return null;
  return {pocetak:a.toISOString(),kraj:b.toISOString(),minutes:Math.floor((b-a)/60000)};
}

export function attendanceDrafts(event) {
  const records=attendanceRecords(event);
  return Object.fromEntries(memberIds(event).map(id=>{
    const row=records.get(id);
    return [id,{raw:row?formatAttendanceMinutes(row.minutes):"",range:row&&attendanceRange(row.pocetak,row.kraj),original:row||null,dirty:false}];
  }));
}

export function draftAttendanceMinutes(draft) {
  if(!draft||!String(draft.raw??"").trim())return null;
  if(!draft.dirty&&draft.original)return draft.original.minutes;
  return parseMemberTime(draft.raw);
}

// Empty time is not zero. Keep member IDs and metadata even when an existing time is cleared.
export function attendancePayload(event,drafts) {
  const records=[],current=attendanceRecords(event),raw=Array.isArray(event.clanSudjelovanje)?event.clanSudjelovanje:[];
  for(const id of memberIds(event)) {
    const draft=drafts[id];
    // Other participants are preserved exactly, even if a legacy record has no duration.
    if(!draft||!draft.dirty){records.push(...raw.filter(row=>row?.id===id));continue;}
    if(!String(draft.raw??"").trim())continue;
    const minutes=draftAttendanceMinutes(draft);
    if(minutes===null)throw Error("Neispravno trajanje. Upiši npr. 1:30 ili 90 minuta.");
    const {pocetak,kraj,autoFull,...previous}=current.get(id)||{};
    const range=draft.range?attendanceRange(draft.range.pocetak,draft.range.kraj):null;
    if(draft.range&&(!range||range.minutes!==minutes))throw Error("Provjeri vrijeme dolaska i odlaska.");
    records.push({...previous,id,minutes,...(range?{pocetak:range.pocetak,kraj:range.kraj}:{})});
  }
  return {clanovi:memberIds(event),clanSudjelovanje:records};
}

export function attendanceVersion(event) {
  const time=value=>eventDate(value)?.toISOString()||"";
  const records=[...attendanceRecords(event)].sort(([a],[b])=>a.localeCompare(b))
    .map(([id,r])=>[id,r.minutes,time(r.pocetak),time(r.kraj),r.autoFull===true]);
  const pending=(Array.isArray(event.clanSudjelovanje)?event.clanSudjelovanje:[]).filter(r=>r?.autoFull===true&&!attendanceRecords(event).has(r.id)).map(r=>r.id).sort();
  return JSON.stringify([memberIds(event).sort(),records,pending,time(event.pocetak),time(event.kraj)]);
}

export function attendanceProgress(event) {
  const records=attendanceRecords(event),ids=memberIds(event);
  const recorded=ids.filter(id=>records.has(id)).length;
  return {total:ids.length,recorded,missing:ids.length-recorded,minutes:ids.reduce((sum,id)=>sum+(records.get(id)?.minutes||0),0)};
}

// Only new participants default to full attendance. Pending automatic rows follow the event once an end is entered.
// An individual manual correction or explicit empty time is not overwritten.
export function defaultAttendance(previous,ids,start,end,enabled=true){
  const range=attendanceRange(start,end);
  const oldIds=new Set(memberIds(previous||{}));
  const records=Array.isArray(previous?.clanSudjelovanje)?previous.clanSudjelovanje:[];
  return [...new Set(ids)].flatMap(id=>{
    const existing=records.filter(r=>r?.id===id);
    if(existing.length){
      if(existing.length===1&&existing[0].autoFull===true){
        const {pocetak,kraj,minutes,...rest}=existing[0];
        return [{...rest,id,...(range||{}),autoFull:true}];
      }
      return existing;
    }
    return enabled&&!oldIds.has(id)?[{id,...(range||{}),autoFull:true}]:[];
  });
}
