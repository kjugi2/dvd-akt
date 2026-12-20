import useActiveOrg from "../hooks/useActiveOrg";
import {mayEdit,mayDelete} from "./permissionsUtils";
import {useState} from "react";
import {useSearchParams} from "react-router-dom";
import {AtestiAPI} from "../services/db";
import useBookData from "../hooks/useBookData";
import {InsightHeader,Metric,Panel,Notice,Table,DeadlineBadge} from "../components/InsightUI";
import {BookModal,Field,Section} from "../components/BookUI";
import {CatalogPage,RowActions,LoadState} from "../components/CatalogUI";
import {formatCalendarDate,normalizeCalendarDate,deadlineStatus} from "./calendarDates";
import {ALL_TYPES,TYPES,GROUP_ORDER,atestRows,atestDraft,atestPayload,atestName,matches} from "./catalogUtils";

export default function PregledOpremeAtesti(){return <CatalogPage Page={Atesti}/>;}
const statusOptions=[["valid","Važeći"],["soon","Istječe u 30 dana"],["expired","Istekli"],["missing","Bez valjanog datuma"]];
function Atesti({orgId}){
  const session=useActiveOrg(),canEdit=mayEdit(session,"atesti"),canDelete=mayDelete(session,"atesti");
  const {data,ready,error}=useBookData(orgId,["atesti"]);
  const [params,setParams]=useSearchParams(),linked=params.get("atest")||"";
  const [query,setQuery]=useState(""),[type,setType]=useState(""),[status,setStatus]=useState(""),[modal,setModal]=useState(null),[draft,setDraft]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[formError,setFormError]=useState("");
  const rows=atestRows(data.atesti);
  const types=[...new Set([...ALL_TYPES,...rows.map(a=>a.vrsta)])];
  const visible=rows.filter(a=>(!linked||a.id===linked)&&(!type||a.vrsta===type)&&(!status||a.status.code===status)&&matches(query,a.naziv,a.vrsta,a.proizvodac,a.serijskiBroj,a.godinaProizvodnje,a.aparatTip,a.aparatKg,a.bocaTip,a.bocaVolumenL));
  const groups=[...new Set([...GROUP_ORDER,...visible.map(a=>a.kategorija)])].map(name=>({name,rows:visible.filter(a=>a.kategorija===name)})).filter(g=>g.rows.length);
  function open(row=null){setModal({row});setDraft(atestDraft(row));setFormError("");setMessage("");}
  function field(key,value){setDraft(d=>({...d,[key]:value}));}
  function clear(){setQuery("");setType("");setStatus("");if(linked){const next=new URLSearchParams(params);next.delete("atest");setParams(next,{replace:true});}}
  async function save(e){
    e.preventDefault();if(busy||!ready||!modal)return;setBusy(true);setFormError("");
    try{const p=atestPayload(draft,modal.row);if(modal.row)await AtestiAPI.update(orgId,modal.row.id,p);else await AtestiAPI.create(orgId,p);setModal(null);}catch(e){setFormError(e.message||"Spremanje nije uspjelo.");}finally{setBusy(false);}
  }
  async function remove(row){if(!canDelete)return;if(busy||!ready||!window.confirm('Obrisati atest za „'+row.naziv+'”?'))return;setBusy(true);setMessage("");try{await AtestiAPI.remove(orgId,row.id);}catch(e){setMessage(e.message||"Brisanje nije uspjelo.");}finally{setBusy(false);}}
  const count=code=>ready?rows.filter(a=>a.status.code===code).length:"—";
  const input=(key,props={})=><input {...props} value={draft[key]} onChange={e=>field(key,e.target.value)}/>;
  const select=(key,options)=><select value={draft[key]} onChange={e=>field(key,e.target.value)}>{!options.some(([k])=>k===draft[key])&&<option value={draft[key]}>{draft[key]}</option>}{options.map(([k,label])=><option key={k} value={k}>{label}</option>)}</select>;
  const columns=[{key:"naziv",label:"Naziv opreme",render:a=><div className="fi-row-main"><strong>{a.naziv||a.vrsta}</strong><small>{a.vrsta}</small></div>},{key:"proizvodac",label:"Proizvođač / godina",render:a=><div className="fi-row-main"><span>{a.proizvodac||"—"}</span><small>{a.godinaProizvodnje||"—"}</small></div>},{key:"serijskiBroj",label:"Serijski broj",render:a=>a.serijskiBroj||"—"},{key:"atestDatumYMD",label:"Atest napravljen",render:a=>formatCalendarDate(a.atestDatumYMD)},{key:"vrijediDoYMD",label:"Vrijedi do",render:a=><div className="fi-row-main"><strong>{formatCalendarDate(a.vrijediDoYMD)}</strong><DeadlineBadge row={a.status}/></div>},{key:"actions",label:"Akcije",render:a=><RowActions canEdit={canEdit} canDelete={canDelete} edit={()=>open(a)} remove={()=>remove(a)} disabled={busy}/>}];
  return <><InsightHeader title="Pregled opreme – atesti" subtitle="Evidencija atesta i rokova valjanosti opreme."><button className="fi-primary" onClick={()=>open()} disabled={!canEdit||!ready||busy}>+ Dodaj atest</button></InsightHeader>
  <LoadState ready={ready} error={error}/>{message&&<Notice error>{message}</Notice>}
  <div className="fi-metrics cat-five"><Metric label="Ukupno atesta" value={ready?rows.length:"—"}/><Metric label="Važeći" value={count("valid")} tone="green"/><Metric label="Istječu uskoro" value={count("soon")} tone="warning"/><Metric label="Istekli" value={count("expired")} tone="red"/><Metric label="Bez datuma" value={count("missing")}/></div>
  <Panel title="Pregled rokova" subtitle={ready?visible.length+" od "+rows.length+" zapisa":undefined}><div className="bk-filters"><Field label="Pretraži"><input type="search" placeholder="Naziv, proizvođač, serijski broj…" value={query} onChange={e=>setQuery(e.target.value)}/></Field><Field label="Vrsta opreme"><select value={type} onChange={e=>setType(e.target.value)}><option value="">Sve vrste</option>{types.map(t=><option key={t}>{t}</option>)}</select></Field><Field label="Valjanost"><select value={status} onChange={e=>setStatus(e.target.value)}><option value="">Svi statusi</option>{statusOptions.map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></Field><button className="fi-quiet" onClick={clear}>Očisti filtre</button></div>{linked&&<div className="bk-link-filter">Prikaz atesta povezanog s obavijesti na početnoj stranici.</div>}</Panel>
  {ready&&(groups.length?groups.map(g=><Panel key={g.name} title={g.name} subtitle={g.rows.length+" zapisa"}><Table columns={columns} rows={g.rows}/></Panel>):<Panel title="Atesti"><Table rows={[]} columns={columns} empty="Nema atesta koji odgovaraju odabranim filtrima."/></Panel>)}
  {modal&&draft&&<BookModal title={modal.row?"Uredi atest":"Dodaj atest"} description="Unesi podatke o opremi i datum valjanosti." close={()=>setModal(null)} submit={save} busy={busy} error={formError} wide disableSave={!ready}>
    <Section title="Podaci o opremi"><div className="bk-form-grid"><Field label="Vrsta opreme" required>{select("vrsta",types.map(t=>[t,t]))}</Field><Field label="Naziv (po želji)">{input("nazivRaw",{placeholder:"Dodatni naziv opreme"})}</Field>
    {draft.vrsta===TYPES.APARAT&&<><Field label="Tip aparata" required>{select("aparatTip",[["S","S"],["P","P"],["CO2","CO₂"]])}</Field><Field label="Kilaža (kg)" required>{input("aparatKg",{inputMode:"decimal",required:true,placeholder:"9"})}</Field></>}
    {draft.vrsta===TYPES.IA_BOCA&&<><Field label="Tip boce" required>{select("bocaTip",[["celicna","Čelična"],["kompozitna","Kompozitna"]])}</Field><Field label="Volumen (L)" required>{input("bocaVolumenL",{inputMode:"decimal",required:true,placeholder:"6,8"})}</Field></>}
    <Field label="Proizvođač">{input("proizvodac")}</Field><Field label="Godina proizvodnje">{input("godinaProizvodnje",{inputMode:"numeric",placeholder:"2026"})}</Field><Field label="Serijski broj" wide>{input("serijskiBroj")}</Field></div></Section>
    <Section title="Atest i valjanost"><div className="bk-form-grid"><Field label="Atest napravljen">{input("atestDatumYMD",{type:"date"})}</Field><Field label="Vrijedi do">{input("vrijediDoYMD",{type:"date"})}</Field></div>{modal.row&&["atestDatumYMD","vrijediDoYMD"].some(k=>modal.row[k]&&!normalizeCalendarDate(modal.row[k])&&!draft[k])&&<p className="cat-help">Stari datum nije prepoznat. Ostat će sačuvan ako ne upišeš novi datum.</p>}<div className="cat-preview"><div><small>Naziv u evidenciji</small><strong>{atestName(draft)}</strong></div><DeadlineBadge row={deadlineStatus(draft.vrijediDoYMD)}/></div></Section>
  </BookModal>}</>;
}
