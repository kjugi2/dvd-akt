import {useEffect,useMemo,useRef,useState} from "react";
import EventDateTimePicker from "./EventDateTimePicker";
import {eventDate,eventDuration,foldText,durationLabel,memberIds} from "../pages/dogadajiUtils";
import {attendanceDrafts,attendanceRange,draftAttendanceMinutes,formatAttendanceMinutes} from "../pages/attendanceUtils";
import {format} from "date-fns";
import {compareMembers,memberParticipantLabel} from "../pages/clanoviUtils";

const dateLabel=date=>date?format(date,"dd.MM.yyyy. HH:mm"):"—";
const rangeText=range=>range?dateLabel(eventDate(range.pocetak))+" – "+dateLabel(eventDate(range.kraj)):"";

function MemberRange({event,draft,id,onApply,onClose}) {
  const [start,setStart]=useState(()=>eventDate(draft.range?.pocetak)||eventDate(event.pocetak));
  const [end,setEnd]=useState(()=>{
    const saved=eventDate(draft.range?.kraj);
    if(saved)return saved;
    const start=eventDate(event.pocetak),minutes=draftAttendanceMinutes(draft);
    return start&&minutes!==null?new Date(+start+minutes*60000):eventDate(event.kraj);
  });
  const [clock,setClock]=useState("");
  const range=attendanceRange(start,end);
  const eventStart=eventDate(event.pocetak),eventEnd=eventDate(event.kraj);
  const outside=range&&((eventStart&&start<eventStart)||(eventEnd&&end>eventEnd));
  const section=useRef(null);
  useEffect(()=>{
    section.current?.scrollIntoView?.({block:"nearest"});
  },[]);
  return <div ref={section} className="ev-range-editor" onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();if(clock)setClock("");else onClose();}}}>
    <div className="ev-range-fields">
      <EventDateTimePicker id={"attendance-from-"+id} label="Dolazak" value={start} onChange={setStart} fallback={eventStart}
        open={clock==="start"} blocked={clock==="end"} onOpen={()=>setClock("start")} onClose={()=>setClock("")}/>
      <EventDateTimePicker id={"attendance-to-"+id} label="Odlazak" value={end} onChange={setEnd} fallback={start||eventEnd} minDate={start} durationFrom={start}
        open={clock==="end"} blocked={clock==="start"} onOpen={()=>setClock("end")} onClose={()=>setClock("")}/>
    </div>
    <div className="ev-range-footer">
      <div>{range?<><small>Trajanje sudjelovanja</small><strong>{durationLabel(range.minutes)}</strong></>:<small>Odaberi dolazak i odlazak. Odlazak ne može biti prije dolaska.</small>}</div>
      <button type="button" className="ev-quiet" onClick={onClose}>Odustani</button>
      <button type="button" className="ev-primary" disabled={!range||!!clock} onClick={()=>onApply(range)}>Primijeni raspon</button>
    </div>
    {outside&&<p className="ev-time-hint">Ovaj član ima vrijeme izvan raspona događaja (npr. priprema ili pospremanje).</p>}
  </div>;
}

export default function AttendanceEditor({event,selectedIds,onClose,onSave,clanovi}) {
  const [drafts,setDrafts]=useState(()=>attendanceDrafts(event));
  const [query,setQuery]=useState("");
  const [rangeId,setRangeId]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [savedMessage,setSavedMessage]=useState("");
  const saveRef=useRef(false);
  const ids=selectedIds||memberIds(event);
  const people=useMemo(()=>ids.map(id=>(clanovi||[]).find(c=>c.id===id)||{id,ime:"Član nije u evidenciji",prezime:"",uloga:""})
    .sort(compareMembers),[ids,clanovi]);
  const list=people.filter(c=>foldText([c.ime,c.prezime,memberParticipantLabel(c)].join(" ")).includes(foldText(query)));
  const totalEvt=eventDuration(event),knownRange=attendanceRange(event.pocetak,event.kraj);
  const recorded=ids.filter(id=>draftAttendanceMinutes(drafts[id])!==null).length;
  const total=ids.reduce((sum,id)=>sum+(draftAttendanceMinutes(drafts[id])??0),0);
  const missing=ids.filter(id=>!String(drafts[id]?.raw??"").trim()).length;
  const invalid=ids.some(id=>String(drafts[id]?.raw??"").trim()&&draftAttendanceMinutes(drafts[id])===null);
  const update=(id,change)=>{setDrafts(prev=>({...prev,[id]:{...prev[id],...change,dirty:true}}));setError("");setSavedMessage("");};
  const useFull=id=>update(id,{raw:formatAttendanceMinutes(totalEvt),range:knownRange});
  const fillMissing=()=>{
    if(!knownRange)return;
    setDrafts(prev=>Object.fromEntries(ids.map(id=>[id,String(prev[id]?.raw??"").trim()?prev[id]:{...prev[id],raw:formatAttendanceMinutes(totalEvt),range:knownRange,dirty:true}])));
    setError("");setSavedMessage("Popunjena su samo prazna vremena. Ranije unesena vremena nisu promijenjena.");
  };
  useEffect(()=>{
    const key=e=>{
      if(e.key==="Escape"&&!busy&&!e.defaultPrevented){
        e.preventDefault();if(rangeId)setRangeId("");else onClose();
      }
    };
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  },[busy,rangeId,onClose]);

  async function submit(){
    if(saveRef.current||rangeId||invalid||!ids.length)return;
    saveRef.current=true;setBusy(true);setError("");
    try{await onSave(drafts);}
    catch(e){setError(e?.message||"Spremanje vremena nije uspjelo. Pokušaj ponovno.");}
    finally{saveRef.current=false;setBusy(false);}
  }
  return <div className="modal-overlay ev-overlay" onClick={()=>{if(!busy)onClose();}}>
    <div className="modal ev-modal ev-time-modal ev-attendance-modal" onClick={e=>e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="ev-time-title">
      <div className="modal-header ev-modal-header">
        <div><h3 id="ev-time-title">Vrijeme sudjelovanja članova</h3><p>{event.naziv||"Događaj"} · {dateLabel(eventDate(event.pocetak))}</p></div>
        <button type="button" className="ev-icon-button" aria-label="Zatvori" disabled={busy} onClick={onClose}>×</button>
      </div>
      <div className="modal-body modal-scroll ev-modal-body">
        <div className="ev-time-summary ev-attendance-summary">
          <div><span>Trajanje događaja</span><strong>{knownRange?durationLabel(totalEvt):"Nije uneseno"}</strong></div>
          <div><span>Evidentirano članova</span><strong>{recorded} / {ids.length}</strong><small>{missing} bez vremena</small></div>
          <div><span>Ukupno vrijeme članova</span><strong>{durationLabel(total)}</strong></div>
        </div>
        <div className="ev-time-toolbar">
          <input type="search" aria-label="Pretraži članove" placeholder="Pretraži članove…" value={query} disabled={busy||!!rangeId} onChange={e=>setQuery(e.target.value)}/>
          {knownRange&&missing>0&&<button type="button" className="ev-quiet" disabled={busy||!!rangeId} onClick={fillMissing}>Popuni prazna punim trajanjem ({missing})</button>}
        </div>
        <p className="ev-time-hint">Upiši trajanje (npr. 1:30 ili 90 minuta) ili odaberi točan dolazak i odlazak. Prazno vrijeme nije isto što i 0 minuta.</p>
        {savedMessage&&<p className="ev-time-message" role="status">{savedMessage}</p>}
        <div className="ev-time-members">
          {list.map(c=>{
            const draft=drafts[c.id]||{raw:""},n=draftAttendanceMinutes(draft);
            const isInvalid=!!String(draft.raw??"").trim()&&n===null;
            return <div className="ev-time-row ev-attendance-row" key={c.id}>
              <div className="ev-attendance-person">
                <span className="ev-avatar" aria-hidden="true">{(c.ime||"?").charAt(0)}{(c.prezime||"").charAt(0)}</span>
                <div><strong>{c.ime} {c.prezime}</strong><small>{draft.range?rangeText(draft.range):memberParticipantLabel(c)||"Sudionik"}</small></div>
              </div>
              <span className={"ev-attendance-badge "+(n!==null?"ev-attendance-done":"ev-attendance-missing")}>{n!==null?"Evidentirano":"Bez vremena"}</span>
              <div className="ev-time-actions">
                <input aria-label={"Trajanje: "+c.ime+" "+c.prezime} aria-invalid={isInvalid} value={draft.raw} placeholder="h:mm"
                  disabled={busy||!!rangeId} onChange={e=>update(c.id,{raw:e.target.value,range:null})}
                  onBlur={()=>{if(draft.dirty&&n!==null&&draft.raw!==formatAttendanceMinutes(n))update(c.id,{raw:formatAttendanceMinutes(n)});}}/>
                <button type="button" className="ev-quiet" disabled={busy||!!rangeId} onClick={()=>setRangeId(c.id)}>Od – do</button>
                {knownRange&&<button type="button" className="ev-quiet" disabled={busy||!!rangeId} onClick={()=>useFull(c.id)}>Puno</button>}
                <button type="button" className="ev-quiet ev-clear-time" disabled={busy||!!rangeId||!draft.raw} onClick={()=>update(c.id,{raw:"",range:null})} aria-label={"Obriši vrijeme za "+c.ime+" "+c.prezime}>×</button>
              </div>
              {rangeId===c.id&&<MemberRange key={c.id} event={event} draft={draft} id={c.id}
                onClose={()=>setRangeId("")} onApply={range=>{update(c.id,{raw:formatAttendanceMinutes(range.minutes),range});setRangeId("");}}/>}
            </div>;
          })}
          {!list.length&&<div className="ev-time-empty">{ids.length?"Nema članova koji odgovaraju pretrazi.":"Nema sudionika. Dodaj članove u događaj."}</div>}
        </div>
      </div>
      {error&&<p className="ev-form-error" role="alert">{error}</p>}
      {invalid&&<p className="ev-form-error" role="alert">Provjeri označeno trajanje.</p>}
      {rangeId&&<p className="etp-save-hint" role="status">Primijeni raspon ili odustani od njega prije spremanja.</p>}
      <div className="modal-footer ev-modal-footer">
        <button type="button" className="ev-quiet" disabled={busy} onClick={onClose}>Odustani</button>
        <button type="button" className="ev-primary" disabled={busy||!!rangeId||invalid||!ids.length} onClick={submit}>{busy?"Spremanje…":"Spremi vremena članova"}</button>
      </div>
    </div>
  </div>;
}
