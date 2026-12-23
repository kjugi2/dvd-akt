import {useState} from "react";
import {useNavigate,Link} from "react-router-dom";
import useActiveOrg from "../hooks/useActiveOrg";
import {mayView} from "../pages/permissionsUtils";
import FireTrackIcon from "./FireTrackIcon";
import "../pages/EquipmentDirectory.css";
export default function EquipmentQuickAccess(){
 const session=useActiveOrg(),navigate=useNavigate(),[q,setQ]=useState("");
 const base="/app/"+encodeURIComponent(session.orgId)+"/popis-opreme";
 if(!mayView(session,"popisOpreme")||!mayView(session,"inventar"))return null;
 return <section className="equipment-quick" aria-label="Brzi pristup opremi">
   <div><h3>Pronađi opremu</h3><p>Skeniraj QR naljepnicu ili upiši naziv / inventarni broj.</p></div>
   <form onSubmit={e=>{e.preventDefault();navigate(base+"?"+new URLSearchParams({q:q.trim(),brzo:"1"}));}}>
    <input type="search" aria-label="Naziv ili inventarni broj" placeholder="Npr. AG001, agregat…" value={q} onChange={e=>setQ(e.target.value)}/>
    <button type="submit" className="eq-button">Traži</button>
    <Link to={base+"?scan=1"} className="eq-button eq-red"><FireTrackIcon name="qr"/> Skeniraj QR</Link>
   </form>
 </section>;
}
