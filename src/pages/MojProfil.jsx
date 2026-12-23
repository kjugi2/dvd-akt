import {useEffect,useState} from "react";
import {GoogleAuthProvider,linkWithPopup,reload,sendPasswordResetEmail} from "firebase/auth";
import {doc,onSnapshot,collection,query,where,updateDoc,serverTimestamp} from "firebase/firestore";
import {useActiveOrg} from "../hooks/useActiveOrg";
import {auth,db} from "../lib/firebase";
import {mayView} from "./permissionsUtils";
import {profilePhone,personalStatistics,ownAssignments,durationLabel} from "./profileUtils";
import {displayMemberRole,normalizeSpecialties,formatMemberDate} from "./clanoviUtils";
import {authError} from "./loginUtils";
import {AUTH_ACTION_SETTINGS} from "../constants/site";
import {GoogleMark} from "./Prijava";
import FireTrackIcon from "../components/FireTrackIcon";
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
export default function MojProfil(){
  const session=useActiveOrg(),{user,orgId,orgName,clanId,fullName,active,loading,isSuperAdmin,role}=session;
  const scope=active&&!loading&&!isSuperAdmin&&orgId&&clanId&&user?.uid?orgId+":"+clanId+":"+user.uid:null;
  const personal=useServerProfileData(scope?doc(db,"orgs",orgId,"clanovi",clanId):null,scope+":member");
  const assignments=useServerProfileData(scope?query(collection(db,"orgs",orgId,"zaduzenja"),where("clanId","==",clanId)):null,scope+":assign");
  const canEvents=!!scope&&mayView(session,"dogadaji");
  const events=useServerProfileData(canEvents?collection(db,"orgs",orgId,"dogadaji"):null,scope+":events:"+canEvents);
  const [year,setYear]=useState(String(new Date().getFullYear())),[phone,setPhone]=useState(null),[notice,setNotice]=useState(null),[busy,setBusy]=useState(""),[revision,setRevision]=useState(0);
  useEffect(()=>{setPhone(null);setNotice(null);},[scope,user?.uid]);
  if(loading)return <p>Učitavanje profila…</p>;
  if(!active||!user)return <p>Nemaš aktivan pristup. Javi se administratoru.</p>;
  const member=personal.data,name=fullName||user.displayName||user.email||"Korisnik";
  const stats=events.status==="ready"?personalStatistics(events.data,clanId,year):null;
  const equipment=assignments.status==="ready"?ownAssignments(assignments.data,clanId):null;
  const providers=(auth.currentUser?.uid===user.uid?auth.currentUser:user).providerData||[];
  const linkedGoogle=providers.find(p=>p.providerId==="google.com");
  async function action(kind){
    if(busy)return;
    setBusy(kind);setNotice(null);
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
      }else if(kind==="phone"&&scope&&member){
        await updateDoc(doc(db,"orgs",orgId,"clanovi",clanId),{telefon:profilePhone(phone??member.telefon),updatedAt:serverTimestamp()});
        setPhone(null);setNotice({ok:true,text:"Broj telefona je spremljen."});
      }
    }catch(error){setNotice({ok:false,text:error?.code?authError(error.code):error.message||"Radnja nije uspjela."});}
    finally{setBusy("");}
  }
  return <div className="ft-profile" data-account-revision={revision}>
    <header className="ft-profile-heading"><div><h1>Moj profil</h1><p>Osobni podaci, načini prijave i moje evidencije.</p></div></header>
    <section className="ft-profile-card ft-profile-identity"><div className="ft-profile-avatar"><FireTrackIcon name="users" size={28}/></div><div><h2>{name}</h2><p>{isSuperAdmin?roleNames.superadmin:roleNames[role]}{orgName?" · "+orgName:""}</p><p>{user.email}</p></div></section>
    {notice&&<p role={notice.ok?"status":"alert"} className={"ft-profile-notice "+(notice.ok?"ok":"error")}>{notice.text}</p>}
    <div className="ft-profile-grid">
    <section className="ft-profile-card"><h2>Osobni podaci</h2>
      <dl><dt>E-mail za prijavu</dt><dd>{user.email||"—"}</dd></dl>
      {member?<><dl><dt>Ime i prezime</dt><dd>{[member.ime,member.prezime].filter(Boolean).join(" ")||name}</dd><dt>Uloga</dt><dd>{displayMemberRole(member.uloga)||"—"}</dd><dt>Datum rođenja</dt><dd>{formatMemberDate(member.datumRodenja)||"—"}</dd><dt>Čin</dt><dd>{member.cin||"—"}</dd><dt>Specijalnosti</dt><dd>{normalizeSpecialties(member.specijalnosti).join(", ")||"—"}</dd></dl><form onSubmit={e=>{e.preventDefault();void action("phone");}}><label>Broj telefona<input type="tel" maxLength={40} value={phone??member.telefon??""} onChange={e=>setPhone(e.target.value)}/></label><button className="ft-profile-primary" disabled={!!busy||phone===null} type="submit">Spremi telefon</button></form></>:<p>{personal.status==="loading"?"Učitavanje članskih podataka…":personal.status==="error"?"Članski podaci nisu dostupni.":"Račun nije povezan sa zapisom člana. Za povezivanje se obrati administratoru."}</p>}
    </section>
    <section className="ft-profile-card"><h2>Prijava i sigurnost</h2>
      <div className="ft-profile-auth"><GoogleMark/><div><strong>Google račun</strong><p>{linkedGoogle?linkedGoogle.email||"Povezan":"Nije povezan"}</p></div></div>
      {linkedGoogle?<p className="ft-profile-connected">✓ Google račun je povezan.</p>:<><p>Odaberi svoj Google račun. Povezuj ga iz ovog profila, ne stvaranjem drugog FireTrack računa.</p><button className="ft-profile-primary" disabled={!!busy} onClick={()=>void action("google")}>Poveži Google račun</button></>}
      <hr/><p><strong>Lozinka</strong></p><button className="ft-profile-secondary" disabled={!!busy||!user.email} onClick={()=>void action("reset")}>Pošalji poveznicu za promjenu lozinke</button>
      <p className="ft-profile-muted">Automatska odjava nakon {isSuperAdmin?30:60} minuta neaktivnosti.</p>
    </section>
    </div>
    {!!scope&&<><section className="ft-profile-card"><div className="ft-profile-section-head"><h2>Moja statistika</h2><label>Godina <select value={year} onChange={e=>setYear(e.target.value)}><option value="">Sve godine</option>{Array.from({length:10},(_,i)=>new Date().getFullYear()-i).map(y=><option key={y}>{y}</option>)}</select></label></div>
    {stats?<><div className="ft-profile-stats">{[["Događaji",stats.events],["Intervencije",stats.interventions],["Vježbe",stats.training],["Evidentirano vrijeme",durationLabel(stats.minutes)]].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>{stats.withoutTime>0&&<p>{stats.withoutTime} sudjelovanja nema uneseno osobno vrijeme.</p>}</>:<p>{events.status==="loading"?"Učitavanje statistike…":canEvents?"Statistika trenutno nije dostupna.":"Osobna statistika trenutačno zahtijeva dozvolu pregleda događaja."}</p>}
    </section><section className="ft-profile-card"><h2>Moja zadužena oprema</h2>{equipment?equipment.length?<ul className="ft-profile-equipment">{equipment.map(e=><li key={e.id}><div><strong>{e.naziv||"Oprema"}</strong><p>{e.inv||"Bez inventarnog broja"}</p></div><span>{e.kolicina??1} {e.jedinica||"kom"}</span></li>)}</ul>:<p>Nema aktivnih zaduženja.</p>:<p>{assignments.status==="loading"?"Učitavanje opreme…":"Zaduženja trenutno nisu dostupna."}</p>}</section></>}
  </div>;
}
