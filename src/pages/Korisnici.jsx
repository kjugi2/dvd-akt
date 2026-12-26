import {useEffect,useState} from "react";
import {collection,onSnapshot,query,orderBy,limit} from "firebase/firestore";
import {db} from "../lib/firebase";
import {useActiveOrg} from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import {memberName} from "./evidencijaUtils";
import {MODULES,NAV_GROUPS,LEVELS,LABELS,cleanPermissions,requiredViews,preset} from "./permissionsUtils";
import {compareMembers,displayMemberRole} from "./clanoviUtils";
import {accountForPerson,accountStatus,inviteLink,normalizedEmail,saveAccountAccess,validEmail} from "../services/accountAccess";
import "./Korisnici.css";

export default function Korisnici({orgId:requestedOrgId,embedded=false}={}){
  const session=useActiveOrg(),{user,role,isSuperAdmin}=session;
  const orgId=requestedOrgId||session.orgId;
  const canManage=session.active&&(isSuperAdmin||role==="admin")&&!!orgId&&(!requestedOrgId||isSuperAdmin||requestedOrgId===session.orgId);
  const {data:roster,ready:rosterReady,error:rosterError}=useBookData(orgId,["clanovi"]);
  const people=roster.clanovi.slice().sort(compareMembers);
  const [accounts,setAccounts]=useState([]),[loaded,setLoaded]=useState(false),[selected,setSelected]=useState(null),[form,setForm]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState(""),[search,setSearch]=useState("");
  const [original,setOriginal]=useState(null),[invitation,setInvitation]=useState("");
  const [audit,setAudit]=useState([]),[auditLoaded,setAuditLoaded]=useState(false),[auditError,setAuditError]=useState("");
  useEffect(()=>{
    if(!canManage)return;
    return onSnapshot(collection(db,"orgs",orgId,"members"),{includeMetadataChanges:true},snap=>{
      if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites){setAccounts(snap.docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>(a.fullName||a.id).localeCompare(b.fullName||b.id,"hr")));setLoaded(true);}
    },()=>{setAccounts([]);setLoaded(false);setError("Ne mogu učitati korisnike.");});
  },[orgId,canManage]);
  useEffect(()=>{
    if(!canManage)return;
    const q=query(collection(db,"orgs",orgId,"accountAudit"),orderBy("at","desc"),limit(30));
    return onSnapshot(q,{includeMetadataChanges:true},snap=>{
      if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites){setAudit(snap.docs.map(d=>({...d.data(),id:d.id})));setAuditLoaded(true);setAuditError("");}
    },()=>{setAuditError("Zapisnik pristupa nije dostupan. Provjeri jesu li objavljena nova sigurnosna pravila.");setAuditLoaded(false);});
  },[orgId,canManage]);
  const own=normalizedEmail(user?.email);
  useEffect(()=>{if(form)document.getElementById("ft-permission-form")?.scrollIntoView({block:"start"});},[selected,!!form]);
  const byPerson=person=>accounts.find(a=>a.clanId===person.id);
  
  const begin=(account=null,person=null,bootstrap=false)=>{
    const linked=person||people.find(p=>p.id===account?.clanId);
    setOriginal(account);setSelected(account?.id||"");setForm({bootstrap,clanId:linked?.id||"",fullName:linked?memberName(linked):account?.fullName||"",email:account?.id||linked?.email||"",role:account?.role||(bootstrap?"admin":"member"),active:account?account.active===true:true,permissions:cleanPermissions(account?.permissions)});setNotice("");setError("");setInvitation("");
  };
  const pickPerson=id=>{
    const person=people.find(p=>p.id===id);
    if(!person){setForm(f=>({...f,clanId:"",fullName:selected?f.fullName:"",email:selected?f.email:""}));return;}
    const linked=accountForPerson(person,accounts);
    if(!selected&&linked){begin(linked,person);return;}
    setForm(f=>({...f,clanId:person.id,fullName:memberName(person),email:selected?f.email:person.email||""}));
  };
  const change=(key,value)=>setForm(f=>({...f,[key]:value}));
  const grant=(key,value)=>setForm(f=>({...f,permissions:{...f.permissions,[key]:value}}));
  const groupGrant=(keys,value)=>setForm(f=>({...f,permissions:{...f.permissions,...Object.fromEntries(keys.map(k=>[k,value]))}}));
  const addViews=form?.role==="member"?requiredViews(form.permissions):[];
  async function save(e){
    e.preventDefault();if(!form||busy||!canManage)return;
    const person=people.find(p=>p.id===form.clanId);
    if(!rosterReady||(!selected&&!person&&!form.bootstrap)||form.clanId&&!person){setError("Odaberi postojećeg člana iz evidencije.");return;}
    const email=normalizedEmail(form.email),fullName=person?memberName(person):form.fullName.trim();
    if(person&&accounts.some(a=>a.clanId===person.id&&a.id!==selected)){setError("Ovaj član već ima povezan korisnički račun. Uredi postojeći račun.");return;}
    if(!fullName||!validEmail(email)||email===own){setError("Unesi valjano ime i e-mail druge osobe.");return;}
    if(accounts.some(a=>a.id===email&&a.id!==selected)){setError("Korisnik već postoji. Otvori ga za uređivanje.");return;}
    if(form.role==="admin"&&!window.confirm("Ovaj korisnik imat će sva prava u DVD-u, uključujući dodjelu prava drugima. Nastaviti?"))return;
    if(selected&&email!==selected&&!window.confirm("Promjena e-maila ukida pristup staroj adresi. Korisnik mora potvrditi novu adresu i prijaviti se novim računom. Nastaviti?"))return;
    if(addViews.length&&!window.confirm("Za odabrane funkcije potrebno je pravo pregleda i za: "+addViews.map(k=>LABELS[k]).join(", ")+". Član će moći vidjeti i te kartice. Potvrđuješ?"))return;
    setBusy(true);setError("");
    try{
      await saveAccountAccess(db,{orgId,actor:{uid:user.uid,email:user.email,isSuperAdmin:!!isSuperAdmin},form:{...form,email,fullName},original,bootstrap:form.bootstrap});
      setNotice(selected&&email===selected?"Dozvole su spremljene.":"Pristup je dodijeljen. Pošalji korisniku poveznicu za registraciju ili mu reci da se prijavi postojećim računom.");
      if(!selected||email!==selected)setInvitation(email);
      setForm(null);setSelected(null);setOriginal(null);
    }catch(e){setError(e.code==="permission-denied"?"Spremanje odbijeno. Provjeri nova sigurnosna pravila ili pripada li e-mail drugom društvu.":e.message||"Spremanje nije uspjelo.");}
    finally{setBusy(false);}
  }
  async function copyInvite(email){
    const text=["FireTrack – pristup društvu","E-mail za prijavu: "+email,"Registriraj račun i potvrdi e-mail: "+inviteLink(window.location.href,import.meta.env.VITE_FIREBASE_PROJECT_ID),"Ako već imaš račun, prijavi se s istom adresom."].join("\n");
    try{await navigator.clipboard.writeText(text);setNotice("Pozivnica je kopirana. Pošalji je članu.");}
    catch{setInvitation(email);setNotice("Kopiraj poveznicu i e-mail iz pozivnice ispod.");}
  }
  const matches=(value)=>String(value??"").toLocaleLowerCase("hr").includes(search.trim().toLocaleLowerCase("hr"));
  const canBootstrap=isSuperAdmin&&!accounts.some(a=>a.role==="admin"&&a.active===true);
  const eventLabels={workspaceEntry:"Ulaz SuperAdmina u društvo",accessGranted:"Dodijeljen pristup",accessChanged:"Promijenjen pristup",emailChanged:"Promijenjen e-mail pristupa"};
  const actorLabels={admin:"Administrator",superadmin:"SuperAdmin"};
  const when=stamp=>stamp?.toDate?stamp.toDate().toLocaleString("hr-HR"):"—";
  if(!canManage)return null;
  return <div className={"perm-page"+(embedded?" perm-embedded":"")}>
    <header className="perm-header"><div><h2>Korisnici i dozvole</h2><p>Članstvo u DVD-u ne daje automatski pristup aplikaciji.</p></div><div className="perm-presets">{canBootstrap&&<button type="button" className="perm-primary" disabled={!loaded||!rosterReady||busy} onClick={()=>begin(null,null,true)}>+ Dodaj prvog administratora</button>}<button className="perm-primary" disabled={!loaded||!rosterReady||busy||!people.length} onClick={()=>begin()}>+ Ovlasti člana</button></div></header>
    {notice&&<div className="perm-notice" role="status">{notice}</div>}
    {invitation&&<section className="perm-panel perm-invitation"><h3>Pozivnica za korisnika</h3><span>{invitation}</span><input aria-label="Poveznica za registraciju" readOnly value={inviteLink(window.location.href,import.meta.env.VITE_FIREBASE_PROJECT_ID)} onFocus={e=>e.target.select()}/><div className="perm-presets"><button type="button" className="perm-primary" onClick={()=>copyInvite(invitation)}>Kopiraj pozivnicu</button><button type="button" className="perm-quiet" onClick={()=>setInvitation("")}>Zatvori</button></div><p className="perm-help">Pozivnicu pošalji samostalno. Član mora potvrditi tu e-mail adresu. Ovdje se ne kreira lozinka.</p></section>}{error&&<div className="perm-notice perm-error" role="alert">{error}</div>}
    <input type="search" aria-label="Pretraži članove i korisnike" placeholder="Pretraži ime ili e-mail…" value={search} onChange={e=>setSearch(e.target.value)}/>
    <section className="perm-panel"><h3>Članovi DVD-a</h3><p className="perm-help">Odaberi osobu iz postojeće evidencije. Ne stvara se novi zapis u kartici Članovi.</p>
      {rosterError&&<div className="perm-notice perm-error">{rosterError}</div>}
      {!rosterReady||!loaded?<p>Učitavanje članova…</p>:!people.length?<p>Nema članova u evidenciji.</p>:<div className="perm-list">{people.filter(p=>matches([memberName(p),p.email,accountForPerson(p,accounts)?.id].join(" "))).map(p=>{
        const linked=byPerson(p),candidate=accountForPerson(p,accounts);
        return <div className="perm-user" key={p.id}><div><strong>{memberName(p)}</strong><small>{p.email||candidate?.id||"Nema upisanog e-maila"}{candidate?.id&&p.email&&normalizedEmail(p.email)!==candidate.id?" · Prijava: "+candidate.id:""}</small></div>
          <span className={"perm-tag "+(candidate?.active?"perm-active":"")}>{accountStatus(candidate)}</span><span>{candidate?.role==="admin"?"Administrator":displayMemberRole(p.uloga)||"Član"}</span><button type="button" className="perm-quiet" disabled={candidate?.id===own||busy} onClick={()=>begin(candidate,p)}>{candidate?.id===own?"Tvoj račun":linked?"Dozvole":candidate?"Poveži račun":"Dodijeli pristup"}</button></div>;
      })}</div>}
    </section>
    <section className="perm-panel"><h3>Korisnički računi</h3><div className="perm-counts"><span>{rosterReady?people.length+" članova":"Članovi se učitavaju"}</span><span>{accounts.length} korisničkih računa</span><span>{accounts.filter(a=>a.active).length} aktivnih</span><span>{accounts.filter(a=>a.role==="admin"&&a.active).length} administratora</span></div>

      {!loaded?<p>Učitavanje…</p>:<div className="perm-list">{accounts.filter(a=>matches(a.fullName+" "+a.id)).map(a=><div className="perm-user" key={a.id}><div><strong>{a.fullName||a.id}{a.id===own?" (ti)":""}</strong><small>{a.id}{a.clanId?" · Povezan član":" · Nije povezan s članom"}{a.firstLoginAt?" · Prva prijava: "+when(a.firstLoginAt):""}</small></div><span className={"perm-tag "+(a.active?"perm-active":"")}>{accountStatus(a)}</span><span>{a.role==="admin"?"Administrator":MODULES.filter(([key])=>a.permissions?.[key]>=1).length+" kartica"}</span><div className="perm-account-actions"><button type="button" className="perm-quiet" disabled={a.id===own||busy} onClick={()=>begin(a)}>{a.id===own?"Tvoj račun":"Dozvole"}</button>{a.active&&a.id!==own&&<button type="button" className="perm-quiet" onClick={()=>copyInvite(a.id)}>Kopiraj pozivnicu</button>}</div></div>)}</div>}
    </section>
    {form&&<form id="ft-permission-form" className="perm-panel" onSubmit={save}><div className="perm-form-head"><h3>{selected?"Uredi pristup":"Dodijeli pristup članu"}</h3><button type="button" className="perm-quiet" disabled={busy} onClick={()=>{setForm(null);setError("");}}>Zatvori</button></div>
      <div className="perm-fields"><label>Član iz evidencije<select required={!selected&&!form.bootstrap} value={form.clanId} onChange={e=>pickPerson(e.target.value)} disabled={busy||!rosterReady}><option value="">{selected||form.bootstrap?"Nije povezan – odaberi člana (opcija)":"Odaberi postojećeg člana…"}</option>{people.filter(p=>!byPerson(p)||byPerson(p).id===selected||p.id===form.clanId).map(p=><option key={p.id} value={p.id}>{memberName(p)}{p.uloga?" · "+p.uloga:""}</option>)}</select></label>{!form.clanId&&(selected||form.bootstrap)&&<label>Ime i prezime<input required value={form.fullName} onChange={e=>change("fullName",e.target.value)}/></label>}<label>E-mail za prijavu<input type="email" required disabled={!!selected&&!isSuperAdmin} value={form.email} onChange={e=>change("email",e.target.value)}/></label><label>Vrsta računa<select value={form.role} disabled={form.bootstrap} onChange={e=>change("role",e.target.value)}><option value="member">Prilagođene dozvole</option><option value="admin">Administrator – sve</option></select></label><label className="perm-check"><input type="checkbox" checked={form.active} onChange={e=>change("active",e.target.checked)}/> Aktivan pristup</label></div>
      {form.role==="admin"?<div className="perm-notice">Administrator ima sve kartice, sva prava i može ovlastiti druge korisnike u ovom DVD-u. Vlastiti pristup nije moguće mijenjati.</div>:<>
        <div className="perm-presets"><span>Predlošci:</span>{[["none","Bez prava"],["viewer","Pregled svega"],["secretary","Tajnik – liječnički"],["operator","Operativa"]].map(([key,label])=><button type="button" className="perm-quiet" key={key} onClick={()=>change("permissions",preset(key))}>{label}</button>)}</div>
        <div className="perm-matrix">{NAV_GROUPS.map(group=><section className="perm-group" key={group.id}>
          <div className="perm-group-heading"><strong>{group.label}</strong><select aria-label={"Dodijeli pravo cijeloj grupi: "+group.label} value={group.keys.every(k=>form.permissions[k]===form.permissions[group.keys[0]])?form.permissions[group.keys[0]]:"mixed"} onChange={e=>{if(e.target.value!=="mixed")groupGrant(group.keys,Number(e.target.value));}}><option value="mixed" disabled>Različite dozvole</option>{LEVELS.map((label,i)=><option key={i} value={i}>{label}</option>)}</select></div>
          {group.keys.map(key=><label key={key}><span>{LABELS[key]}{key==="clanovi"&&<small>Uvid uključuje osobne podatke, OIB i datume liječničkih.</small>}{key==="prijedlozi"&&<small>Razina 2: predaja i uređivanje vlastitih novih prijedloga. Razina 3: obrada svih prijedloga i pretvaranje u zadatke uz ovlast Zadaci.</small>}{key==="zadaci"&&<small>Razina 1: pregled; razina 2: dodavanje, raspodjela i izvršenje zadataka. Za dodjelu članovima potreban je pregled Članova.</small>}{key==="popisOpreme"&&<small>Karton i QR pregled; radnje ovise o dozvolama povezanih evidencija.</small>}{key==="podmladak"&&<small>Pregled podmlatka; unos podataka ovisi o pravima Članova i Događaja.</small>}{["kilometraza","odrzavanjeVozila"].includes(key)&&<small>Samostalna ovlast; potreban je pregled Vozila.</small>}</span><select value={form.permissions[key]} onChange={e=>grant(key,Number(e.target.value))}>{LEVELS.map((label,i)=><option key={i} value={i}>{label}</option>)}</select></label>)}
        </section>)}
          <label><span>Puni prikaz aplikacije<small>Omogućuje prelazak na postojeći izbornik, bez dodatnih prava nad podacima.</small></span><select value={form.permissions.puniPrikaz>=1?1:0} onChange={e=>grant("puniPrikaz",Number(e.target.value))}><option value={0}>Nije dopušteno</option><option value={1}>Dopušteno</option></select></label>
          <label><span>Uređivanje liječničkih pregleda<small>Samo datumi pregleda i isteka; potreban uvid u Članove.</small></span><select value={form.permissions.lijecnicki>=2?2:0} onChange={e=>grant("lijecnicki",Number(e.target.value))}><option value={0}>Nije dopušteno</option><option value={2}>Dopušteno</option></select></label>
        </div>
        <p className="perm-help">Pregled članova uključuje postojeća osobna i liječničke podatke. Za uređivanje datuma potrebna je dodatna dozvola, čak i uz uređivanje članova. Evidencija kvara u kontrolnoj knjizi može promijeniti operativno stanje povezane opreme, ali ne i inventarne brojeve ili količine. Zaključavanje inventure i dodjela dozvola ostaju samo administratoru.</p>
        {!!addViews.length&&<div className="perm-notice"><strong>Dodatni povezani pregledi potrebni za odabrane funkcije:</strong><p>{addViews.map(key=>LABELS[key]).join(", ")}.</p> Dodat će se samo nakon tvoje potvrde.</div>}
      </>}
      <div className="perm-form-head"><button type="button" className="perm-quiet" disabled={busy} onClick={()=>setForm(null)}>Odustani</button><button type="submit" className="perm-primary" disabled={busy||!rosterReady||(!selected&&!form.clanId&&!form.bootstrap)}>{busy?"Spremanje…":"Spremi dozvole"}</button></div>
    </form>}
    <section className="perm-panel"><h3>Zapisnik pristupa</h3><p className="perm-help">Posljednjih 30 evidentiranih dodjela i promjena prava te ulazaka SuperAdmina. Starije radnje prije ove nadogradnje nisu zabilježene.</p>{auditError?<div className="perm-notice perm-error">{auditError}</div>:!auditLoaded?<p>Učitavanje…</p>:!audit.length?<p>Nema evidentiranih radnji.</p>:<div className="perm-list">{audit.map(a=><div key={a.id} className="perm-audit-row"><div><strong>{eventLabels[a.action]||a.action}</strong><small>{a.previousEmail?a.previousEmail+" → ":""}{a.accountEmail}</small></div><div>{actorLabels[a.actorRole]||a.actorRole}<small>{a.actorEmail||a.actorUid}</small></div><small>{when(a.at)}</small></div>)}</div>}</section>
  </div>;
}
