import {useEffect,useRef,useState} from "react";
import {BookModal,Field} from "./BookUI";
import {Notice} from "./InsightUI";
import {db,auth} from "../lib/firebase";
import {reportPeople,reportMemberName} from "../pages/eventReportUtils";
import {compareMembers} from "../pages/clanoviUtils";
import {loadReportSettings} from "../services/reportSettings";
import {createEventReport} from "../services/interventionReport.js";
import {loadEventPhotos} from "../services/interventionPhotos";
import "../pages/Evidencije.css";
import "../pages/ReportSettings.css";
export default function EventReportDialog({event,group,session,clanovi=[],vozila=[],oprema=[],close}){
  const youth=session.orgType==="youth",defaults=reportPeople(session,clanovi);
  const [reporter,setReporter]=useState(defaults.reporter),[commander,setCommander]=useState(youth?event.voditelj||"":defaults.commander);
  const [logo,setLogo]=useState(null),[loading,setLoading]=useState(true),[logoError,setLogoError]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const life=useRef(false);
  useEffect(()=>{
    life.current=true;
    loadReportSettings(db,session.orgId).then(r=>{if(life.current)setLogo(r.logo);}).catch(()=>{if(life.current)setLogoError(true);}).finally(()=>{if(life.current)setLoading(false);});
    return()=>{life.current=false;};
  },[session.orgId]);
  async function download(e){
    e.preventDefault();if(busy||loading)return;
    setBusy(true);setError("");
    try{
      const photos=await loadEventPhotos(db,session.orgId,event);
      if(!life.current||auth.currentUser?.uid!==session.user?.uid)return;
      const pdf=createEventReport({event,group,youthOnly:youth,orgName:session.orgName,logo,reporter:reporter.trim(),commander:commander.trim(),clanovi,vozila,oprema,photos});
      pdf.save("Izvješće-"+(event.naziv||"dogadaj").replace(/[^\p{L}\p{N}]+/gu,"-")+".pdf");
      close();
    }catch(err){if(life.current)setError(err.message||"Izrada PDF izvješća nije uspjela.");}
    finally{if(life.current)setBusy(false);}
  }
  return <div className="ft-books rs-report-dialog"><BookModal title="Izradi PDF izvješće" description={event.naziv||"Događaj"} close={close} submit={download} busy={busy} error={error} saveLabel={logoError?"Preuzmi PDF bez logotipa":"Preuzmi PDF"} disableSave={loading||!reporter.trim()}>
    {loading?<Notice>Učitavanje logotipa društva…</Notice>:logoError?<Notice error>Logotip nije bilo moguće učitati. Izvješće možeš preuzeti bez logotipa.</Notice>:null}
    <div className="rs-report-fields">
      <Field label="Izvjestitelj" required><input value={reporter} onChange={e=>setReporter(e.target.value)} maxLength={240} required list="report-members"/></Field>
      <Field label={youth?"Voditelj / mentor":"Zapovjednik"}><input value={commander} onChange={e=>setCommander(e.target.value)} maxLength={240} list="report-members" placeholder="Upiši ili odaberi člana"/></Field>
    </div>
    <datalist id="report-members">{[...clanovi].sort(compareMembers).filter(c=>reportMemberName(c)).map(c=><option key={c.id} value={reportMemberName(c)}/>)}</datalist>
    {!commander.trim()&&!youth&&<p className="rs-report-note">{defaults.commanderCount>1?"U evidenciji je više zapovjednika. Odaberi odgovarajućeg.":"Zapovjednik nije odabran. Potpisno mjesto ostaje prazno."}</p>}
    <p className="rs-report-note">Imena se koriste samo u ovom PDF-u. Ne mijenjaju podatke događaja.</p>
  </BookModal></div>;
}
