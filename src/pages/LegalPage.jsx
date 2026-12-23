import {Link} from "react-router-dom";
import {LEGAL_VERSION,LEGAL_DATE,PROVIDER,TERMS,PRIVACY,DPA} from "../legal/documents";
import {LegalLinks} from "../components/LegalChecks";
import "./LegalUI.css";
const documents={terms:TERMS,privacy:PRIVACY,dpa:DPA};
export default function LegalPage({kind}){
 const document=documents[kind]||TERMS;
 return <div key={kind} className="ft-legal-page">
  <header className="ft-legal-header"><Link to="/" className="ft-legal-brand"><span>Fire</span>Track</Link><nav><Link to="/prijava">Prijava</Link><button type="button" onClick={()=>window.print()}>Ispis / PDF</button></nav></header>
  <main className="ft-legal-paper">
   <h1>{document.title}</h1>
   <div className="ft-legal-meta"><span>Verzija {LEGAL_VERSION}</span><span>{LEGAL_DATE}</span></div>
   <p className="ft-legal-draft" role="note">Radni nacrt za pregled — nije konačna verzija za sklapanje ugovora. Prije objave potrebno je potvrditi stvarne uvjete obrade podataka.</p>
   <p className="ft-legal-intro">{document.intro}</p>
   <div className="ft-legal-provider"><strong>{PROVIDER.name}</strong><span>Vl. {PROVIDER.owner} · {PROVIDER.address}</span><span>OIB: {PROVIDER.oib}</span><a href={"mailto:"+PROVIDER.email}>{PROVIDER.email}</a></div>
   {document.sections.map(([title,paragraphs])=><section key={title}><h2>{title}</h2>{paragraphs.map((p,i)=><p key={i}>{p}</p>)}</section>)}
   <LegalLinks/>
  </main>
  <footer>© 2026 FireTrack · kTech</footer>
 </div>;
}
