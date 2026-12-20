import {useEffect,useState} from "react";
import {collection,doc,onSnapshot,serverTimestamp,writeBatch} from "firebase/firestore";
import {db} from "../lib/firebase";
import {useActiveOrg} from "../hooks/useActiveOrg";
import {MODULES,LEVELS,LABELS,cleanPermissions,requiredViews,withRequiredViews,preset} from "./permissionsUtils";
import "./Korisnici.css";

export default function Korisnici(){
  const {orgId,user,role}=useActiveOrg();
  const [accounts,setAccounts]=useState([]),[loaded,setLoaded]=useState(false),[selected,setSelected]=useState(null),[form,setForm]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState(""),[search,setSearch]=useState("");
  useEffect(()=>{
    if(role!=="admin"||!orgId)return;
    return onSnapshot(collection(db,"orgs",orgId,"members"),{includeMetadataChanges:true},snap=>{
      if(!snap.metadata.fromCache){setAccounts(snap.docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>(a.fullName||a.id).localeCompare(b.fullName||b.id,"hr")));setLoaded(true);}
    },()=>{setAccounts([]);setError("Ne mogu učitati korisnike.");});
  },[orgId,role]);
  const own=(user?.email||"").toLowerCase();
  const begin=(account=null)=>{
    setSelected(account?.id||"");setForm({fullName:account?.fullName||"",email:account?.id||"",role:account?.role||"member",active:account?account.active===true:true,permissions:cleanPermissions(account?.permissions)});setNotice("");setError("");
  };
  const change=(key,value)=>setForm(f=>({...f,[key]:value}));
  const grant=(key,value)=>setForm(f=>({...f,permissions:{...f.permissions,[key]:value}}));
  const addViews=form?.role==="member"?requiredViews(form.permissions):[];
  async function save(e){
    e.preventDefault();if(!form||busy||role!=="admin")return;
    const email=form.email.trim().toLowerCase(),fullName=form.fullName.trim();
    if(!fullName||!/^\S+@\S+\.\S+$/.test(email)||email.includes("/")||email===own){setError("Unesi valjano ime i e-mail druge osobe.");return;}
    if(!selected&&accounts.some(a=>a.id===email)){setError("Korisnik već postoji. Otvori ga za uređivanje.");return;}
    if(form.role==="admin"&&!window.confirm("Ovaj korisnik imat će sva prava u DVD-u, uključujući dodjelu prava drugima. Nastaviti?"))return;
    if(addViews.length&&!window.confirm("Za odabrane funkcije potrebno je pravo pregleda i za: "+addViews.map(k=>LABELS[k]).join(", ")+". Član će moći vidjeti i te kartice. Potvrđuješ?"))return;
    setBusy(true);setError("");
    try{
      const batch=writeBatch(db),member=doc(db,"orgs",orgId,"members",email),index=doc(db,"userIndex",email);
      const common={email,fullName,role:form.role,active:form.active};
      const permissions=form.role==="admin"?{}:withRequiredViews(form.permissions);
      if(selected){
        batch.update(member,{...common,permissions,updatedAt:serverTimestamp()});
        batch.update(index,{...common,updatedAt:serverTimestamp()});
      }else{
        batch.set(member,{...common,permissions,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
        batch.set(index,{...common,orgId,updatedAt:serverTimestamp()});
      }
      await batch.commit();
      setNotice(selected?"Dozvole su spremljene.":"Pristup je dodijeljen. Korisnik neka registrira navedeni e-mail i potvrdi ga ili se prijavi postojećim računom.");
      setForm(null);setSelected(null);
    }catch(e){setError(e.code==="permission-denied"?"Spremanje odbijeno. E-mail možda pripada drugom društvu ili nemaš odgovarajuće ovlasti.":"Spremanje nije uspjelo: "+e.message);}
    finally{setBusy(false);}
  }
  if(role!=="admin")return null;
  return <div className="perm-page">
    <header className="perm-header"><div><h2>Korisnici i dozvole</h2><p>Upravljaj pristupom FireTracku unutar svojeg DVD-a.</p></div><button className="perm-primary" disabled={!loaded||busy} onClick={()=>begin()}>+ Dodaj korisnika</button></header>
    {notice&&<div className="perm-notice" role="status">{notice}</div>}{error&&<div className="perm-notice perm-error" role="alert">{error}</div>}
    <section className="perm-panel"><h3>Korisnički računi</h3><div className="perm-counts"><span>{accounts.length} korisnika</span><span>{accounts.filter(a=>a.active).length} aktivnih</span><span>{accounts.filter(a=>a.role==="admin"&&a.active).length} administratora</span></div>
      <input type="search" aria-label="Pretraži korisnike" placeholder="Pretraži ime ili e-mail…" value={search} onChange={e=>setSearch(e.target.value)}/>
      {!loaded?<p>Učitavanje…</p>:<div className="perm-list">{accounts.filter(a=>(a.fullName+" "+a.id).toLowerCase().includes(search.toLowerCase())).map(a=><div className="perm-user" key={a.id}><div><strong>{a.fullName||a.id}{a.id===own?" (ti)":""}</strong><small>{a.id}</small></div><span className={"perm-tag "+(a.active?"perm-active":"")}>{a.active?"Aktivan":"Neaktivan"}</span><span>{a.role==="admin"?"Administrator":MODULES.filter(([key])=>a.permissions?.[key]>=1).length+" kartica"}</span><button type="button" className="perm-quiet" disabled={a.id===own||busy} onClick={()=>begin(a)}>{a.id===own?"Tvoj račun":"Dozvole"}</button></div>)}</div>}
    </section>
    {form&&<form className="perm-panel" onSubmit={save}><div className="perm-form-head"><h3>{selected?"Uredi korisnika":"Novi korisnik"}</h3><button type="button" className="perm-quiet" disabled={busy} onClick={()=>{setForm(null);setError("");}}>Zatvori</button></div>
      <div className="perm-fields"><label>Ime i prezime<input required value={form.fullName} onChange={e=>change("fullName",e.target.value)}/></label><label>E-mail za prijavu<input type="email" required disabled={!!selected} value={form.email} onChange={e=>change("email",e.target.value)}/></label><label>Vrsta računa<select value={form.role} onChange={e=>change("role",e.target.value)}><option value="member">Prilagođene dozvole</option><option value="admin">Administrator – sve</option></select></label><label className="perm-check"><input type="checkbox" checked={form.active} onChange={e=>change("active",e.target.checked)}/> Aktivan pristup</label></div>
      {form.role==="admin"?<div className="perm-notice">Administrator ima sve kartice, sva prava i može ovlastiti druge korisnike u ovom DVD-u. Vlastiti pristup nije moguće mijenjati.</div>:<>
        <div className="perm-presets"><span>Predlošci:</span>{[["none","Bez prava"],["viewer","Pregled svega"],["secretary","Tajnik – liječnički"],["operator","Operativa"]].map(([key,label])=><button type="button" className="perm-quiet" key={key} onClick={()=>change("permissions",preset(key))}>{label}</button>)}</div>
        <div className="perm-matrix">{MODULES.map(([key,label])=><label key={key}><span>{label}{key==="clanovi"&&<small>Uvid uključuje osobne podatke, OIB i datume liječničkih.</small>}</span><select value={form.permissions[key]} onChange={e=>grant(key,Number(e.target.value))}>{LEVELS.map((label,i)=><option key={i} value={i}>{label}</option>)}</select></label>)}
          <label><span>Uređivanje liječničkih pregleda<small>Samo datumi pregleda i isteka; potreban uvid u Članove.</small></span><select value={form.permissions.lijecnicki>=2?2:0} onChange={e=>grant("lijecnicki",Number(e.target.value))}><option value={0}>Nije dopušteno</option><option value={2}>Dopušteno</option></select></label>
        </div>
        <p className="perm-help">Pregled članova uključuje postojeća osobna i liječničke podatke. Za uređivanje datuma potrebna je dodatna dozvola, čak i uz uređivanje članova. Evidencija kvara u kontrolnoj knjizi može promijeniti operativno stanje povezane opreme, ali ne i inventarne brojeve ili količine. Zaključavanje inventure i dodjela dozvola ostaju samo administratoru.</p>
        {!!addViews.length&&<div className="perm-notice"><strong>Dodatni povezani pregledi potrebni za odabrane funkcije:</strong><p>{addViews.map(key=>LABELS[key]).join(", ")}.</p> Dodat će se samo nakon tvoje potvrde.</div>}
      </>}
      <div className="perm-form-head"><button type="button" className="perm-quiet" disabled={busy} onClick={()=>setForm(null)}>Odustani</button><button type="submit" className="perm-primary" disabled={busy}>{busy?"Spremanje…":"Spremi dozvole"}</button></div>
    </form>}
  </div>;
}
