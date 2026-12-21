import {useEffect,useState} from "react";
import {collection,doc,onSnapshot,serverTimestamp,writeBatch} from "firebase/firestore";
import {db} from "../lib/firebase";
import {useActiveOrg} from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import {memberName} from "./evidencijaUtils";
import {MODULES,NAV_GROUPS,LEVELS,LABELS,cleanPermissions,requiredViews,withRequiredViews,preset} from "./permissionsUtils";
import "./Korisnici.css";

export default function Korisnici(){
  const {orgId,user,role}=useActiveOrg();
  const {data:roster,ready:rosterReady,error:rosterError}=useBookData(orgId,["clanovi"]);
  const people=roster.clanovi.slice().sort((a,b)=>memberName(a).localeCompare(memberName(b),"hr"));
  const [accounts,setAccounts]=useState([]),[loaded,setLoaded]=useState(false),[selected,setSelected]=useState(null),[form,setForm]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState(""),[search,setSearch]=useState("");
  useEffect(()=>{
    if(role!=="admin"||!orgId)return;
    return onSnapshot(collection(db,"orgs",orgId,"members"),{includeMetadataChanges:true},snap=>{
      if(!snap.metadata.fromCache){setAccounts(snap.docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>(a.fullName||a.id).localeCompare(b.fullName||b.id,"hr")));setLoaded(true);}
    },()=>{setAccounts([]);setError("Ne mogu učitati korisnike.");});
  },[orgId,role]);
  const own=(user?.email||"").toLowerCase();
  useEffect(()=>{if(form)document.getElementById("ft-permission-form")?.scrollIntoView({block:"start"});},[selected,!!form]);
  const byPerson=person=>accounts.find(a=>a.clanId===person.id);
  const byEmail=person=>{const email=String(person.email||"").trim().toLowerCase();return email?accounts.find(a=>a.id===email&&!a.clanId):null;};
  const begin=(account=null,person=null)=>{
    const linked=person||people.find(p=>p.id===account?.clanId);
    setSelected(account?.id||"");setForm({clanId:linked?.id||"",fullName:linked?memberName(linked):account?.fullName||"",email:account?.id||linked?.email||"",role:account?.role||"member",active:account?account.active===true:true,permissions:cleanPermissions(account?.permissions)});setNotice("");setError("");
  };
  const pickPerson=id=>{
    const person=people.find(p=>p.id===id);
    if(!person){setForm(f=>({...f,clanId:"",fullName:selected?f.fullName:"",email:selected?f.email:""}));return;}
    const linked=byPerson(person)||byEmail(person);
    if(!selected&&linked){begin(linked,person);return;}
    setForm(f=>({...f,clanId:person.id,fullName:memberName(person),email:selected?f.email:person.email||""}));
  };
  const change=(key,value)=>setForm(f=>({...f,[key]:value}));
  const grant=(key,value)=>setForm(f=>({...f,permissions:{...f.permissions,[key]:value}}));
  const groupGrant=(keys,value)=>setForm(f=>({...f,permissions:{...f.permissions,...Object.fromEntries(keys.map(k=>[k,value]))}}));
  const addViews=form?.role==="member"?requiredViews(form.permissions):[];
  async function save(e){
    e.preventDefault();if(!form||busy||role!=="admin")return;
    const person=people.find(p=>p.id===form.clanId);
    if(!rosterReady||(!selected&&!person)||form.clanId&&!person){setError("Odaberi postojećeg člana iz evidencije.");return;}
    const email=form.email.trim().toLowerCase(),fullName=person?memberName(person):form.fullName.trim();
    if(person&&accounts.some(a=>a.clanId===person.id&&a.id!==selected)){setError("Ovaj član već ima povezan korisnički račun. Uredi postojeći račun.");return;}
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
        batch.update(member,{...common,permissions,...(person?{clanId:person.id}:{}),updatedAt:serverTimestamp()});
        batch.update(index,{...common,updatedAt:serverTimestamp()});
      }else{
        batch.set(member,{...common,clanId:person.id,permissions,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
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
    <header className="perm-header"><div><h2>Korisnici i dozvole</h2><p>Upravljaj pristupom FireTracku unutar svojeg DVD-a.</p></div><button className="perm-primary" disabled={!loaded||!rosterReady||busy} onClick={()=>begin()}>+ Ovlasti člana</button></header>
    {notice&&<div className="perm-notice" role="status">{notice}</div>}{error&&<div className="perm-notice perm-error" role="alert">{error}</div>}
    <input type="search" aria-label="Pretraži članove i korisnike" placeholder="Pretraži ime ili e-mail…" value={search} onChange={e=>setSearch(e.target.value)}/>
    <section className="perm-panel"><h3>Članovi DVD-a</h3><p className="perm-help">Odaberi osobu iz postojeće evidencije. Ne stvara se novi zapis u kartici Članovi.</p>
      {rosterError&&<div className="perm-notice perm-error">{rosterError}</div>}
      {!rosterReady||!loaded?<p>Učitavanje članova…</p>:!people.length?<p>Nema članova u evidenciji.</p>:<div className="perm-list">{people.filter(p=>memberName(p).toLocaleLowerCase("hr").includes(search.toLocaleLowerCase("hr"))).map(p=>{const linked=byPerson(p),candidate=linked||byEmail(p);return <div className="perm-user" key={p.id}><div><strong>{memberName(p)}</strong><small>{p.email||"Nema upisanog e-maila"}</small></div><span className={"perm-tag "+(linked?.active?"perm-active":"")}>{linked?linked.active?"Aktivan":"Neaktivan":candidate?"Račun postoji":"Nema pristup"}</span><span>{linked?.role==="admin"?"Administrator":p.uloga||"Član"}</span><button type="button" className="perm-quiet" disabled={candidate?.id===own||busy} onClick={()=>begin(candidate,p)}>{candidate?.id===own?"Tvoj račun":linked?"Dozvole":candidate?"Poveži račun":"Dodijeli pristup"}</button></div>;})}</div>}
    </section>
    <section className="perm-panel"><h3>Korisnički računi</h3><div className="perm-counts"><span>{accounts.length} korisnika</span><span>{accounts.filter(a=>a.active).length} aktivnih</span><span>{accounts.filter(a=>a.role==="admin"&&a.active).length} administratora</span></div>

      {!loaded?<p>Učitavanje…</p>:<div className="perm-list">{accounts.filter(a=>(a.fullName+" "+a.id).toLowerCase().includes(search.toLowerCase())).map(a=><div className="perm-user" key={a.id}><div><strong>{a.fullName||a.id}{a.id===own?" (ti)":""}</strong><small>{a.id}{a.clanId?" · Povezan član":" · Nije povezan s članom"}</small></div><span className={"perm-tag "+(a.active?"perm-active":"")}>{a.active?"Aktivan":"Neaktivan"}</span><span>{a.role==="admin"?"Administrator":MODULES.filter(([key])=>a.permissions?.[key]>=1).length+" kartica"}</span><button type="button" className="perm-quiet" disabled={a.id===own||busy} onClick={()=>begin(a)}>{a.id===own?"Tvoj račun":"Dozvole"}</button></div>)}</div>}
    </section>
    {form&&<form id="ft-permission-form" className="perm-panel" onSubmit={save}><div className="perm-form-head"><h3>{selected?"Uredi pristup":"Dodijeli pristup članu"}</h3><button type="button" className="perm-quiet" disabled={busy} onClick={()=>{setForm(null);setError("");}}>Zatvori</button></div>
      <div className="perm-fields"><label>Član iz evidencije<select required={!selected} value={form.clanId} onChange={e=>pickPerson(e.target.value)} disabled={busy||!rosterReady}><option value="">{selected?"Nije povezan – odaberi člana":"Odaberi postojećeg člana…"}</option>{people.filter(p=>!byPerson(p)||byPerson(p).id===selected||p.id===form.clanId).map(p=><option key={p.id} value={p.id}>{memberName(p)}{p.uloga?" · "+p.uloga:""}</option>)}</select></label>{!form.clanId&&selected&&<label>Ime i prezime (postojeći račun)<input required value={form.fullName} onChange={e=>change("fullName",e.target.value)}/></label>}<label>E-mail za prijavu<input type="email" required disabled={!!selected} value={form.email} onChange={e=>change("email",e.target.value)}/></label><label>Vrsta računa<select value={form.role} onChange={e=>change("role",e.target.value)}><option value="member">Prilagođene dozvole</option><option value="admin">Administrator – sve</option></select></label><label className="perm-check"><input type="checkbox" checked={form.active} onChange={e=>change("active",e.target.checked)}/> Aktivan pristup</label></div>
      {form.role==="admin"?<div className="perm-notice">Administrator ima sve kartice, sva prava i može ovlastiti druge korisnike u ovom DVD-u. Vlastiti pristup nije moguće mijenjati.</div>:<>
        <div className="perm-presets"><span>Predlošci:</span>{[["none","Bez prava"],["viewer","Pregled svega"],["secretary","Tajnik – liječnički"],["operator","Operativa"]].map(([key,label])=><button type="button" className="perm-quiet" key={key} onClick={()=>change("permissions",preset(key))}>{label}</button>)}</div>
        <div className="perm-matrix">{NAV_GROUPS.map(group=><section className="perm-group" key={group.id}>
          <div className="perm-group-heading"><strong>{group.label}</strong><select aria-label={"Dodijeli pravo cijeloj grupi: "+group.label} value={group.keys.every(k=>form.permissions[k]===form.permissions[group.keys[0]])?form.permissions[group.keys[0]]:"mixed"} onChange={e=>{if(e.target.value!=="mixed")groupGrant(group.keys,Number(e.target.value));}}><option value="mixed" disabled>Različite dozvole</option>{LEVELS.map((label,i)=><option key={i} value={i}>{label}</option>)}</select></div>
          {group.keys.map(key=><label key={key}><span>{LABELS[key]}{key==="clanovi"&&<small>Uvid uključuje osobne podatke, OIB i datume liječničkih.</small>}{key==="podmladak"&&<small>Pregled podmlatka; unos podataka ovisi o pravima Članova i Događaja.</small>}{["kilometraza","odrzavanjeVozila"].includes(key)&&<small>Samostalna ovlast; potreban je pregled Vozila.</small>}</span><select value={form.permissions[key]} onChange={e=>grant(key,Number(e.target.value))}>{LEVELS.map((label,i)=><option key={i} value={i}>{label}</option>)}</select></label>)}
        </section>)}
          <label><span>Uređivanje liječničkih pregleda<small>Samo datumi pregleda i isteka; potreban uvid u Članove.</small></span><select value={form.permissions.lijecnicki>=2?2:0} onChange={e=>grant("lijecnicki",Number(e.target.value))}><option value={0}>Nije dopušteno</option><option value={2}>Dopušteno</option></select></label>
        </div>
        <p className="perm-help">Pregled članova uključuje postojeća osobna i liječničke podatke. Za uređivanje datuma potrebna je dodatna dozvola, čak i uz uređivanje članova. Evidencija kvara u kontrolnoj knjizi može promijeniti operativno stanje povezane opreme, ali ne i inventarne brojeve ili količine. Zaključavanje inventure i dodjela dozvola ostaju samo administratoru.</p>
        {!!addViews.length&&<div className="perm-notice"><strong>Dodatni povezani pregledi potrebni za odabrane funkcije:</strong><p>{addViews.map(key=>LABELS[key]).join(", ")}.</p> Dodat će se samo nakon tvoje potvrde.</div>}
      </>}
      <div className="perm-form-head"><button type="button" className="perm-quiet" disabled={busy} onClick={()=>setForm(null)}>Odustani</button><button type="submit" className="perm-primary" disabled={busy||!rosterReady||(!selected&&!form.clanId)}>{busy?"Spremanje…":"Spremi dozvole"}</button></div>
    </form>}
  </div>;
}
