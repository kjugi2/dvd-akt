import {useEffect,useRef,useState} from "react";
import useActiveOrg from "../hooks/useActiveOrg";
import {db} from "../lib/firebase";
import {InsightHeader,Panel,Notice} from "../components/InsightUI";
import {compressPhoto} from "../services/interventionPhotos";
import {loadReportSettings,saveReportSettings} from "../services/reportSettings";
import "./ReportSettings.css";
export default function ReportSettings(){
  const {orgId,orgName,user}=useActiveOrg();
  const [record,setRecord]=useState(null),[logo,setLogo]=useState(null),[dirty,setDirty]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[success,setSuccess]=useState(""),[reload,setReload]=useState(0);
  const generation=useRef(0);
  useEffect(()=>{
    const g=++generation.current;setRecord(null);setLogo(null);setDirty(false);setError("");setSuccess("");
    loadReportSettings(db,orgId).then(r=>{if(g===generation.current){setRecord(r);setLogo(r.logo);}}).catch(()=>{if(g===generation.current)setError("Postavke izvješća nisu dostupne. Provjeri Firestore pravila i vezu.");});
    return()=>{generation.current++;};
  },[orgId,reload]);
  async function pick(e){
    const file=e.target.files?.[0];e.target.value="";if(!file||busy)return;
    const g=generation.current;setBusy(true);setError("");setSuccess("");
    try{const img=await compressPhoto(file);if(g===generation.current){setLogo(img);setDirty(true);}}
    catch(err){if(g===generation.current)setError(err.message);}
    finally{if(g===generation.current)setBusy(false);}
  }
  async function save(){
    if(!record||!dirty||busy)return;
    const g=generation.current;setBusy(true);setError("");setSuccess("");
    try{
      await saveReportSettings(db,orgId,user.uid,logo,record.updatedAt);
      const next=await loadReportSettings(db,orgId);
      if(g===generation.current){setRecord(next);setLogo(next.logo);setDirty(false);setSuccess("Postavke izvješća spremljene.");}
    }catch(err){if(g===generation.current)setError(err.message||"Spremanje nije uspjelo.");}
    finally{if(g===generation.current)setBusy(false);}
  }
  return <div className="ft-insights report-settings"><InsightHeader title="Postavke izvješća" subtitle="Logotip društva za PDF izvješća o događajima."/>
    <Panel title="Logotip DVD-a" subtitle="Spremljeni logotip automatski će se koristiti u novim PDF izvješćima.">
      {error&&<Notice error>{error} <button type="button" className="fi-quiet" disabled={busy} onClick={()=>setReload(n=>n+1)}>Osvježi</button></Notice>}
      {success&&<Notice>{success}</Notice>}
      {!record&&!error&&<Notice>Učitavanje postavki…</Notice>}
      {record&&<>
        <div className="rs-preview"><div className="rs-preview-logo">{logo?<img src={logo.dataUrl} alt="Logotip društva"/>:<span>Bez logotipa</span>}</div><div><strong><b>Fire</b>Track</strong><small>{orgName}</small></div><div className="rs-preview-title">IZVJEŠĆE O INTERVENCIJI</div></div>
        <div className="rs-actions"><label className="fi-btn fi-quiet rs-upload">Odaberi logotip<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={pick}/></label>
          {logo&&<button type="button" className="fi-quiet" disabled={busy} onClick={()=>{setLogo(null);setDirty(true);setSuccess("");}}>Ukloni logotip</button>}
          <button type="button" className="fi-btn fi-primary" onClick={save} disabled={!dirty||busy}>{busy?"Obrada…":"Spremi postavke"}</button>
          {dirty&&<button type="button" className="fi-quiet" disabled={busy} onClick={()=>{setLogo(record.logo);setDirty(false);}}>Odustani od izmjena</button>}
        </div><p className="rs-help">JPG, PNG ili WebP, do 20 MB. Slika se optimizira za ispis na bijeloj podlozi uz zadržavanje omjera stranica.</p>
      </>}
    </Panel>
    <Panel title="Potpisi"><p>Izvjestitelj se predlaže prema prijavljenom korisniku. Zapovjednik se preuzima iz dužnosti članova društva. Oba imena možeš provjeriti ili izmijeniti pri izradi pojedinog izvješća.</p></Panel>
  </div>;
}
