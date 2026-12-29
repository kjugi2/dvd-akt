import {useEffect,useState} from "react";
import {collection,doc,onSnapshot,runTransaction,serverTimestamp} from "firebase/firestore";
import {db} from "../lib/firebase";
import useActiveOrg from "../hooks/useActiveOrg";
import {NOTICE_GROUPS,defaultRouting,normalizeRouting,dutyFlags} from "../../functions/operationalNoticeUtils.js";
import {Panel,Notice} from "./InsightUI";

export default function OperationalNoticeSettings(){
 const session=useActiveOrg(),org=session.orgId,youth=session.orgType==="youth";
 const groups=NOTICE_GROUPS.filter(([id])=>!youth||["events","calendar","members","profile","board","reports"].includes(id));
 const normalize=(key,value)=>({...normalizeRouting(key,value),...(youth?{commander:false,storekeeper:false}:{})});
 const [settings,setSettings]=useState(null),[accounts,setAccounts]=useState(null),[people,setPeople]=useState(null),[type,setType]=useState(youth?"events":"loans"),[draft,setDraft]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(null),[search,setSearch]=useState("");
 useEffect(()=>{
  if(session.role!=="admin"||!org)return;
  let live=true;setSettings(null);setAccounts(null);setPeople(null);setDraft(null);setMessage(null);
  const listen=(name,apply)=>onSnapshot(collection(db,"orgs",org,name),{includeMetadataChanges:true},s=>{
   if(live&&!s.metadata.fromCache&&!s.metadata.hasPendingWrites)apply(s.docs.map(d=>({...d.data(),id:d.id})));
  },()=>{if(live)setMessage({error:true,text:"Postavke ili popis korisnika nisu dostupni. Provjeri dozvole i objavu pravila."});});
  const stops=[listen("operationalNoticeSettings",setSettings),listen("members",setAccounts),listen("clanovi",setPeople)];
  return()=>{live=false;stops.forEach(stop=>stop());};
 },[org,session.user?.uid,session.role]);
 if(session.role!=="admin")return null;
 const stored=settings?.find(s=>s.id===type),value=draft?.value||normalize(type,stored);
 const currentAccounts=(accounts||[]).filter(a=>a.active===true);
 const roster=new Map((people||[]).map(p=>[p.id,p]));
 const name=a=>a.fullName||a.email||a.id;
 const edit=(key,v)=>setDraft(d=>({original:d?d.original:stored,value:{...(d?.value||value),[key]:v}}));
 const changeType=t=>{setType(t);setMessage(null);setSearch("");};
 async function save(){
  if(!draft||busy)return;
  setBusy(true);setMessage(null);
  try{
   const target=doc(db,"orgs",org,"operationalNoticeSettings",type);
   await runTransaction(db,async tx=>{
    const current=(await tx.get(target)).data(),old=draft.original;
    if((current?.updatedAt?.toMillis?.()??null)!==(old?.updatedAt?.toMillis?.()??null))throw Error("Postavke je izmijenio drugi korisnik. Otvori uređivanje ponovno.");
    tx.set(target,{...normalize(type,draft.value),updatedAt:serverTimestamp()});
   });
   setDraft(null);setMessage({text:"Primatelji su spremljeni."});
  }catch(e){setMessage({error:true,text:e.message||"Postavke nisu spremljene."});}finally{setBusy(false);}
 }
 return <Panel title={youth?"Obavijesti o radu s mladeži":"Operativne obavijesti"} subtitle="Odredi primatelje po vrsti zapisa. Uloge se automatski čitaju iz članske evidencije; ne mijenjaju korisničke dozvole.">
  <div className="fc-form">
   {message&&<Notice error={message.error}>{message.text}</Notice>}
   {(!settings||!accounts||!people)?<p>Učitavanje postavki…</p>:<>
   <label>Vrsta obavijesti<select value={type} onChange={e=>changeType(e.target.value)} disabled={!!draft||busy}>{groups.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
   {!youth&&<div className="fc-routing-roles">{[["commander","Zapovjednik"],["storekeeper","Spremištar"]].map(([key,label])=><label key={key} className="fc-check"><input type="checkbox" checked={value[key]} onChange={e=>edit(key,e.target.checked)} disabled={busy}/><span><strong>{label}</strong><small>{currentAccounts.filter(a=>dutyFlags(roster.get(a.clanId)||{})[key]).map(name).join(", ")||"Nema povezanog aktivnog računa"}</small></span></label>)}</div>}
   <label>{youth?"Primatelji (mentori, voditelji i drugi korisnici)":"Dodatni primatelji"}<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Pretraži postojeće korisnike…"/></label>
   <div className="fc-routing-accounts">{currentAccounts.filter(a=>[name(a),a.email].join(" ").toLocaleLowerCase("hr").includes(search.toLocaleLowerCase("hr"))).map(a=><label className="fc-check" key={a.id}><input type="checkbox" checked={value.accounts.includes(a.id)} disabled={busy||!value.accounts.includes(a.id)&&value.accounts.length>=80} onChange={e=>edit("accounts",e.target.checked?[...value.accounts,a.id]:value.accounts.filter(x=>x!==a.id))}/>{name(a)} <small>{a.email}</small></label>)}</div>
   <label className="fc-check"><input type="checkbox" checked={value.push} disabled={busy} onChange={e=>edit("push",e.target.checked)}/> Pošalji i push obavijest primateljima koji su ih uključili</label>
   <p className="fc-muted">Obavijest u aplikaciji ostaje dostupna i bez push obavijesti. Za detalje zapisa potrebna je odgovarajuća dozvola.</p>
   <div className="fc-actions"><button type="button" className="fi-primary" disabled={!draft||busy} onClick={save}>Spremi primatelje</button><button type="button" className="fi-quiet" disabled={busy} onClick={()=>setDraft({original:stored,value:normalize(type,defaultRouting(type))})}>Zadani primatelji</button>{draft&&<button type="button" className="fi-quiet" disabled={busy} onClick={()=>setDraft(null)}>Odustani</button>}</div>
   </>}
  </div>
 </Panel>;
}
