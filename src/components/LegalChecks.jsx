import {Link} from "react-router-dom";
import {LEGAL_VERSION} from "../legal/documents";
import "../pages/LegalUI.css";
export function LegalLinks(){
 return <nav className="ft-legal-links" aria-label="Pravni dokumenti"><Link to="/uvjeti-koristenja">Uvjeti korištenja</Link><Link to="/privatnost">Politika privatnosti</Link><Link to="/ugovor-obrada-podataka">Ugovor za DVD-ove</Link></nav>;
}
export default function LegalChecks({terms,privacy,onTerms,onPrivacy,disabled=false}){
 return <fieldset className="ft-legal-checks" disabled={disabled}>
  <legend>Obavezne potvrde (testna verzija)</legend>
  <div className="ft-legal-check-row"><input id="ft-accept-terms" type="checkbox" checked={terms} onChange={e=>onTerms(e.target.checked)} required/><div><label htmlFor="ft-accept-terms">Pročitao/la sam i prihvaćam uvjete korištenja.</label> <Link to="/uvjeti-koristenja" target="_blank" rel="noopener noreferrer">Otvori uvjete</Link></div></div>
  <div className="ft-legal-check-row"><input id="ft-read-privacy" type="checkbox" checked={privacy} onChange={e=>onPrivacy(e.target.checked)} required/><div><label htmlFor="ft-read-privacy">Pročitao/la sam politiku privatnosti.</label> <Link to="/privatnost" target="_blank" rel="noopener noreferrer">Otvori politiku</Link></div></div>
  <small>Verzija: {LEGAL_VERSION}. Potvrda politike privatnosti nije privola za sve obrade osobnih podataka.</small>
 </fieldset>;
}
