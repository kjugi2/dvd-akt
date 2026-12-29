import {Navigate,useLocation,useNavigate} from "react-router-dom";
import {useActiveOrg} from "../hooks/useActiveOrg";
import {LoginBrand} from "./Prijava";
import {loginDestination} from "./loginUtils";
import FireTrackIcon from "../components/FireTrackIcon";
import LogoutButton from "../components/LogoutButton";
import "./OrgChooser.css";

export default function OrgChooser(){
  const session=useActiveOrg(),navigate=useNavigate(),location=useLocation();
  if(session.isSuperAdmin)return <Navigate replace to="/superadmin"/>;
  const primary=session.primaryOrgId;
  const rows=[...session.memberships].sort((a,b)=>Number(b.orgId===primary)-Number(a.orgId===primary)||a.orgName.localeCompare(b.orgName,"hr"));
  return <div className="login-screen"><main className="login-card ft-org-choice">
    <LoginBrand/><h1 className="login-title">Odaberi društvo</h1>
    <p className="login-intro">{session.user?.email}</p>
    {session.loading?<p role="status">Učitavanje dostupnih društava…</p>:!rows.length?<p role="alert">{session.error||"Nemaš pristup aktivnom društvu."}</p>:<>
      <div className="ft-org-choice-list">{rows.map(org=><article key={org.orgId} className={"ft-org-choice-row"+(org.orgId===primary?" is-primary":"")}>
        <button type="button" className="ft-org-choice-open" onClick={()=>navigate(loginDestination(org.orgId,false,location.state?.from),{replace:true})}>
          <span className="ft-org-choice-icon"><FireTrackIcon name="building" size={23}/></span>
          <span><strong>{org.orgName}</strong><small>{org.role==="admin"?"Administrator":"Član"} · {org.orgId===primary?"Primarno":"Sekundarno"} društvo</small></span>
          <FireTrackIcon name="chevron" size={19}/>
        </button>
      </article>)}</div>
      {rows.length>1&&<p className="ft-org-choice-hint">Društvo možeš promijeniti i postaviti primarno društvo u Mojem profilu.</p>}
    </>}
    <div className="ft-org-choice-logout"><LogoutButton/></div>
  </main></div>;
}
