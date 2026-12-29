import {useEffect,useRef,useState} from "react";
import {useNavigate} from "react-router-dom";
import {GoogleAuthProvider,linkWithPopup,reload,sendPasswordResetEmail} from "firebase/auth";
import {doc,onSnapshot,collection,query,where} from "firebase/firestore";
import {useActiveOrg} from "../hooks/useActiveOrg";
import {auth,db} from "../lib/firebase";
import {scopedCollection} from "../services/orgQueries";
import {mayView} from "./permissionsUtils";
import {PROFILE_CONTACT_KEYS,PROFILE_LABELS,profileContact,personalStatistics,ownAssignments,durationLabel} from "./profileUtils";
import {displayMemberRole,normalizeSpecialties,formatMemberDate} from "./clanoviUtils";
import {authError,loginDestination} from "./loginUtils";
import {AUTH_ACTION_SETTINGS} from "../constants/site";
import {GoogleMark} from "./Prijava";
import FireTrackIcon from "../components/FireTrackIcon";
import useProfilePhoto from "../hooks/useProfilePhoto";
import {prepareProfilePhoto,saveProfileContact,saveProfilePhoto} from "../services/profile";
import "./MojProfil.css";

function useServerProfileData(ref,scope){
  const [result,setResult]=useState({scope:null,status:"loading",data:null});
  useEffect(()=>{
    if(!ref)return;
    let live=true;
    const stop=onSnapshot(ref,{includeMetadataChanges:true},snap=>{
      if(!live||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
      setResult({scope,status:"ready",data:"docs" in snap?snap.docs.map(d=>({...d.data(),id:d.id})):snap.exists()?{...snap.data(),id:snap.id}:null});
    },()=>{if(live)setResult({scope,status:"error",data:null});});
    return()=>{live=false;stop();};
  },[scope]);
  return ref&&result.scope===scope?result:{status:ref?"loading":"unavailable",data:null};
}
const roleNames={admin:"Administrator",member:"Član",superadmin:"Superadministrator"};
function ProfileOrganizations({session,locked,unsaved}){
  const navigate=useNavigate();
  const [saving,setSaving]=useState(""),[feedback,setFeedback]=useState(null);
  const primary=session.primaryOrgId;
  const rows=[...session.memberships].sort((a,b)=>Number(b.orgId===primary)-Number(a.orgId===primary)||a.orgName.localeCompare(b.orgName,"hr"));
  async function setPrimary(id){
    if(saving||locked)return;
    setSaving(id);setFeedback(null);
    try{await session.choosePrimary(id);setFeedback({ok:true,text:"Primarno društvo je spremljeno."});}
    catch{setFeedback({ok:false,text:"Primarno društvo nije spremljeno. Pokušaj ponovno."});}
    finally{setSaving("");}
  }
  function switchOrg(id){
    if(saving||locked||id===session.orgId||!session.memberships.some(m=>m.orgId===id))return;
    navigate(loginDestination(id,false));
  }
  return <section className="ft-profile-card ft-profile-organizations" aria-labelledby="ft-profile-orgs-title">
    <div className="ft-profile-section-head"><h2 id="ft-profile-orgs-title">Moja društva</h2></div>
    <p>Odaberi DVD u kojem želiš raditi. Primarno društvo prikazuje se prvo pri sljedećoj prijavi.</p>
    <div className="ft-profile-org-list">{rows.map(org=>{
      const current=org.orgId===session.orgId,isPrimary=org.orgId===primary;
      return <article key={org.orgId} className={"ft-profile-org-row"+(current?" is-current":"")}>
        <span className="ft-profile-org-icon"><FireTrackIcon name="building" size={23}/></span>
        <div className="ft-profile-org-info"><strong>{org.orgName}</strong><p>{roleNames[org.role]||"Član"}</p>
          <div className="ft-profile-org-tags"><span className={isPrimary?"is-primary":""}>{isPrimary?"Primarno društvo":"Sekundarno društvo"}</span>{current&&<span className="is-current"><FireTrackIcon name="checkbook" size={13}/> Trenutno odabrano</span>}</div>
        </div>
        {rows.length>1&&<div className="ft-profile-org-actions">
          {org.orgId!==session.savedPrimaryOrgId&&<button type="button" className="ft-profile-secondary" disabled={!!saving||locked} onClick={()=>void setPrimary(org.orgId)}>{saving===org.orgId?"Spremanje…":isPrimary?"Potvrdi kao primarno":"Postavi kao primarno"}</button>}
          {!current&&<button type="button" className="ft-profile-primary" disabled={!!saving||locked} onClick={()=>switchOrg(org.orgId)}>Promijeni DVD <FireTrackIcon name="chevron" size={15}/></button>}
        </div>}
      </article>;
    })}</div>
    {unsaved&&rows.length>1&&<p role="status">Prije promjene DVD-a spremi ili odbaci izmjene profila.</p>}
    {feedback&&<p role={feedback.ok?"status":"alert"} className={"ft-profile-notice "+(feedback.ok?"ok":"error")}>{feedback.text}</p>}
  </section>;
}
export default function MojProfil(){
  const session=useActiveOrg(),{user,orgId,orgName,clanId,fullName,active,loading,isSuperAdmin,role}=session;
  const youth=session.orgType==="youth";
  const scope=active&&!loading&&!isSuperAdmin&&orgId&&clanId&&user?.uid?orgId+":"+clanId+":"+user.uid+":"+session.orgType:null;
  const personal=useServerProfileData(scope?doc(db,"orgs",orgId,"clanovi",clanId):null,scope+":member");
  const assignments=useServerProfileData(scope&&!youth?query(collection(db,"orgs",orgId,"zaduzenja"),where("clanId","==",clanId)):null,scope+":assign");
  const canEvents=!!scope&&mayView(session,"dogadaji");
  const events=useServerProfileData(canEvents?scopedCollection(db,orgId,"dogadaji",session.orgType):null,scope+":events:"+canEvents);
  const avatar=useProfilePhoto(session),avatarScope=(isSuperAdmin?"super":orgId)+":"+user?.uid;
  const [year,setYear]=useState(String(new Date().getFullYear())),[draft,setDraft]=useState(null),[photoDraft,setPhotoDraft]=useState(null),[notice,setNotice]=useState(null),[busy,setBusy]=useState(""),[revision,setRevision]=useState(0);
  const photoInput=useRef(null),scopeRef=useRef(null);scopeRef.current=avatarScope;
  useEffect(()=>{setDraft(null);setPhotoDraft(null);setNotice(null);setBusy("");},[scope,avatarScope]);
  if(loading)return <p>Učitavanje profila…</p>;
  if(!active||!user)return <p>Nemaš aktivan pristup. Javi se administratoru.</p>;
  const member=personal.data,name=fullName||user.displayName||user.email||"Korisnik";
  const contactSource=isSuperAdmin?(avatar.status==="ready"?avatar.data:null):member;
  const photo=avatar.data?.photo||"",preview=photoDraft?.value??photo;
  const canEditContact=!!contactSource;
  const contactUnavailable=isSuperAdmin
    ? (avatar.status==="loading"?"Učitavanje privatnih kontaktnih podataka…":"Privatni kontaktni podaci nisu dostupni. Provjeri je li objavljena najnovija verzija Firestore pravila.")
    : !clanId?"Račun nije povezan sa zapisom člana. Administrator treba povezati postojeći račun s članom u kartici Korisnici i dozvole."
    : personal.status==="loading"?"Učitavanje osobnih podataka…"
    : personal.status==="error"?"Osobne podatke nije moguće učitati. Provjeri pristup i sigurnosna pravila."
    :"Povezani zapis člana nije pronađen. Obrati se administratoru.";
  function editContact(){setDraft({original:profileContact(contactSource),value:profileContact(contactSource)});setNotice(null);}
  async function pickPhoto(e){
    const file=e.target.files?.[0];e.target.value="";if(!file||busy||avatar.status!=="ready")return;
    const g=avatarScope;setBusy("photo-pick");setNotice(null);
    try{const value=await prepareProfilePhoto(file);if(scopeRef.current===g)setPhotoDraft({original:photo,value});}
    catch(error){if(scopeRef.current===g)setNotice({ok:false,text:error.message||"Fotografiju nije moguće otvoriti."});}
    finally{if(scopeRef.current===g)setBusy("");}
  }
  const stats=events.status==="ready"?personalStatistics(events.data,clanId,year):null;
  const equipment=assignments.status==="ready"?ownAssignments(assignments.data,clanId):null;
  const providers=(auth.currentUser?.uid===user.uid?auth.currentUser:user).providerData||[];
  const linkedGoogle=providers.find(p=>p.providerId==="google.com");
  async function action(kind){
    if(busy)return;
    const g=avatarScope;setBusy(kind);setNotice(null);
    const current=auth.currentUser;
    try{
      if(!current||current.uid!==user.uid)throw Error("Ponovno se prijavi.");
      if(kind==="google"){
        const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:"select_account",login_hint:current.email||""});
        const credential=await linkWithPopup(current,provider);
        if(credential.user.uid!==current.uid)throw Error("Identitet računa nije sačuvan.");
        await reload(credential.user);
        setRevision(v=>v+1);setNotice({ok:true,text:"Google račun je povezan. Tvoje postojeće članstvo i dozvole nisu mijenjani."});
      }else if(kind==="reset"){
        await sendPasswordResetEmail(auth,current.email,AUTH_ACTION_SETTINGS);
        setNotice({ok:true,text:"Poslana je poveznica za postavljanje nove lozinke."});
      }else if(kind==="contact"&&draft&&canEditContact){
        const changed=await saveProfileContact(db,session,draft.original,draft.value);
        if(scopeRef.current===g){setDraft(null);setNotice({ok:true,text:changed?(isSuperAdmin?"Kontaktni podaci su spremljeni.":"Kontaktni podaci su spremljeni. Administrator društva dobio je obavijest."):"Nema izmjena za spremanje."});}
      }else if(kind==="photo"&&photoDraft){
        const changed=await saveProfilePhoto(db,session,photoDraft.value,photoDraft.original);
        if(scopeRef.current===g){setPhotoDraft(null);setNotice({ok:true,text:changed?(isSuperAdmin?"Profilna fotografija je spremljena.":"Profilna fotografija je spremljena. Administrator društva dobio je obavijest."):"Nema izmjena za spremanje."});}
      }
    }catch(error){if(scopeRef.current===g)setNotice({ok:false,text:error?.code?.startsWith("auth/")?authError(error.code):error?.code==="permission-denied"?"Spremanje nije dopušteno. Provjeri je li objavljena najnovija verzija Firestore pravila.":error.message||"Radnja nije uspjela."});}
    finally{if(scopeRef.current===g)setBusy("");}
  }
  return <div className="ft-profile" data-account-revision={revision}>
    <header className="ft-profile-heading"><div><h1>Moj profil</h1><p>Osobni podaci, načini prijave i moje evidencije.</p></div></header>
    <section className="ft-profile-card ft-profile-identity"><div className="ft-profile-avatar">{preview?<img src={preview} alt="Profilna fotografija"/>:<FireTrackIcon name="users" size={30}/>}</div><div className="ft-profile-identity-copy"><h2>{name}</h2><p>{isSuperAdmin?roleNames.superadmin:roleNames[role]}{orgName?" · "+orgName:""}</p><p>{user.email}</p>
      <div className="ft-profile-actions"><input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={!!busy||avatar.status!=="ready"} onChange={pickPhoto}/>
      <button type="button" className="ft-profile-primary ft-profile-upload" disabled={!!busy||avatar.status!=="ready"} onClick={()=>photoInput.current?.click()}><FireTrackIcon name="user" size={16}/> {photo?"Promijeni fotografiju":"Dodaj profilnu fotografiju"}</button>
      {photo&&!photoDraft&&<button type="button" className="ft-profile-secondary" disabled={!!busy} onClick={()=>setPhotoDraft({original:photo,value:""})}>Ukloni</button>}
      {photoDraft&&<><button type="button" className="ft-profile-primary" disabled={!!busy} onClick={()=>void action("photo")}>Spremi fotografiju</button><button type="button" className="ft-profile-secondary" disabled={!!busy} onClick={()=>setPhotoDraft(null)}>Odustani</button></>}</div>
      {avatar.status==="loading"&&<p>Učitavanje fotografije…</p>}{avatar.status==="error"&&<p role="alert">Fotografija trenutno nije dostupna. Provjeri najnovija sigurnosna pravila. <button type="button" className="ft-profile-secondary" onClick={avatar.retry}>Pokušaj ponovno</button></p>}
    </div></section>
    {notice&&<p role={notice.ok?"status":"alert"} className={"ft-profile-notice "+(notice.ok?"ok":"error")}>{notice.text}</p>}
    {!isSuperAdmin&&session.memberships?.length>0&&<ProfileOrganizations session={session} locked={!!busy||!!draft||!!photoDraft} unsaved={!!draft||!!photoDraft}/>}
    <div className="ft-profile-grid">
    <section className="ft-profile-card"><h2>Osobni podaci</h2>
      <dl><dt>E-mail za prijavu</dt><dd>{user.email||"—"}</dd></dl>
      {member&&<dl><dt>Ime i prezime</dt><dd>{[member.ime,member.prezime].filter(Boolean).join(" ")||name}</dd><dt>Uloga</dt><dd>{displayMemberRole(member.uloga)||"—"}</dd><dt>Datum rođenja</dt><dd>{formatMemberDate(member.datumRodenja)||"—"}</dd>{!youth&&<><dt>OIB</dt><dd>{member.oib||"—"}</dd><dt>Čin</dt><dd>{member.cin||"—"}</dd><dt>Dužnosti</dt><dd>{normalizeSpecialties(member.duznosti).join(", ")||"—"}</dd><dt>Specijalnosti</dt><dd>{normalizeSpecialties(member.specijalnosti).join(", ")||"—"}</dd><dt>Liječnički vrijedi do</dt><dd>{formatMemberDate(member.lijecnicki)||"—"}</dd></>}</dl>}
      <div className="ft-profile-section-head"><h2>Kontaktni podaci</h2>{!draft&&<button type="button" className="ft-profile-primary" disabled={!!busy||!canEditContact} onClick={editContact}>Uredi podatke</button>}</div>
      {canEditContact?<>{draft?<form onSubmit={e=>{e.preventDefault();void action("contact");}}>{PROFILE_CONTACT_KEYS.map(k=><label key={k}>{PROFILE_LABELS[k]}<input type={k==="email"?"email":k==="telefon"?"tel":"text"} maxLength={k==="email"?160:k==="telefon"?40:180} autoComplete={k==="adresa"?"street-address":k==="telefon"?"tel":"email"} value={draft.value[k]} disabled={!!busy} onChange={e=>setDraft(d=>({...d,value:{...d.value,[k]:e.target.value}}))}/></label>)}
      <p className="ft-profile-muted">Kontaktni e-mail ne mijenja e-mail za prijavu.{!isSuperAdmin?" Administrator će dobiti obavijest o izmijenjenim poljima.":""}</p><div className="ft-profile-actions"><button type="submit" className="ft-profile-primary" disabled={!!busy}>Spremi podatke</button><button type="button" className="ft-profile-secondary" disabled={!!busy} onClick={()=>setDraft(null)}>Odustani</button></div></form>:<dl>{PROFILE_CONTACT_KEYS.map(k=><div className="ft-profile-contact-row" key={k}><dt>{PROFILE_LABELS[k]}</dt><dd>{contactSource[k]||"—"}</dd></div>)}</dl>}
      {!isSuperAdmin&&<p className="ft-profile-muted">Za izmjene službenih podataka poput imena, datuma rođenja, OIB-a, čina, dužnosti, specijalnosti i liječničkog obrati se ovlaštenoj osobi.</p>}
      {isSuperAdmin&&<p className="ft-profile-muted">Ovo su privatni kontaktni podaci SuperAdmin računa, nisu povezani s članskom evidencijom pojedinog DVD-a.</p>}</>:<p role="status">{contactUnavailable}</p>}
    </section>
    <section className="ft-profile-card"><h2>Prijava i sigurnost</h2>
      <div className="ft-profile-auth"><GoogleMark/><div><strong>Google račun</strong><p>{linkedGoogle?linkedGoogle.email||"Povezan":"Nije povezan"}</p></div></div>
      {linkedGoogle?<p className="ft-profile-connected">✓ Google račun je povezan.</p>:<><p>Odaberi svoj Google račun. Povezuj ga iz ovog profila, ne stvaranjem drugog FireTrack računa.</p><button className="ft-profile-primary" disabled={!!busy} onClick={()=>void action("google")}>Poveži Google račun</button></>}
      <hr/><p><strong>Lozinka</strong></p><button className="ft-profile-secondary" disabled={!!busy||!user.email} onClick={()=>void action("reset")}>Pošalji poveznicu za promjenu lozinke</button>
      <p className="ft-profile-muted">Automatska odjava nakon {isSuperAdmin?30:60} minuta neaktivnosti.</p>
    </section>
    </div>
    {!!scope&&<><section className="ft-profile-card"><div className="ft-profile-section-head"><h2>Moja statistika</h2><label>Godina <select value={year} onChange={e=>setYear(e.target.value)}><option value="">Sve godine</option>{Array.from({length:10},(_,i)=>new Date().getFullYear()-i).map(y=><option key={y}>{y}</option>)}</select></label></div>
    {stats?<><div className="ft-profile-stats">{[[youth?"Aktivnosti":"Događaji",stats.events],...(!youth?[["Intervencije",stats.interventions],["Vježbe",stats.training]]:[]),["Evidentirano vrijeme",durationLabel(stats.minutes)]].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>{stats.withoutTime>0&&<p>{stats.withoutTime} sudjelovanja nema uneseno osobno vrijeme.</p>}</>:<p>{events.status==="loading"?"Učitavanje statistike…":canEvents?"Statistika trenutno nije dostupna.":"Osobna statistika trenutačno zahtijeva dozvolu pregleda događaja."}</p>}
    </section>{!youth&&<section className="ft-profile-card"><h2>Moja zadužena oprema</h2>{equipment?equipment.length?<ul className="ft-profile-equipment">{equipment.map(e=><li key={e.id}><div><strong>{e.naziv||"Oprema"}</strong><p>{e.inv||"Bez inventarnog broja"}</p></div><span>{e.kolicina??1} {e.jedinica||"kom"}</span></li>)}</ul>:<p>Nema aktivnih zaduženja.</p>:<p>{assignments.status==="loading"?"Učitavanje opreme…":"Zaduženja trenutno nisu dostupna."}</p>}</section>}</>}
  </div>;
}
