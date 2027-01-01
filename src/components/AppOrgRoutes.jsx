// src/components/AppOrgRoutes.jsx
import { Routes, Route, Navigate, useSearchParams } from "react-router-dom";

import MemberHome from "../pages/MemberHome";
import {useMemberView} from "./MemberView";
import Pocetna from "../pages/Pocetna";
import Dogadaji from "../pages/Dogadaji";
import Statistika from "../pages/Statistika";
import Clanovi from "../pages/Clanovi";
import Podmladak from "../pages/Podmladak";
import Vozila from "../pages/Vozila";
import VehicleLedger from "../pages/VehicleLedger";
import Posudbe from "../pages/Posudbe";
import KnjigaZaduzenja from "../pages/KnjigaZaduzenja";
import KontrolnaKnjiga from "../pages/KontrolnaKnjiga";
import Inventura from "../pages/Inventura";
import MasovnoZaduzenje from "../pages/MasovnoZaduzenje";
import DogadajiOprema from "../pages/DogadajiOprema";
import DogadajiPopisAktivnosti from "../pages/DogadajiPopisAktivnosti";
import IzvjestajiSjednica from "../pages/IzvjestajiSjednica";

// 🔥 NOVO
import PregledOpremeAtesti from "../pages/PregledOpremeAtesti";

import useActiveOrg from "../hooks/useActiveOrg";
import {MODULES,mayView,mayEdit,mayViewYouth} from "../pages/permissionsUtils";
import {PermissionPage,LimitedHome} from "./PermissionViews";
import FutureCalendar from "../pages/FutureCalendar";
import VehicleChecks from "../pages/VehicleChecks";
import Planning from "../pages/Planning";
import EquipmentDirectory from "../pages/EquipmentDirectory";
import EquipmentCategories from "../pages/EquipmentCategories";
import EquipmentLabels from "../pages/EquipmentLabels";
import Fuel from "../pages/Fuel";
import ProtectiveGear from "../pages/ProtectiveGear";
import HydrantMap from "../pages/HydrantMap";
import Korisnici from "../pages/Korisnici";
import SigurnosneKopije from "../pages/SigurnosneKopije";
import {AnnouncementBoard,NotificationCenter,SocietySettings} from "../pages/Communication";
import ReportSettings from "../pages/ReportSettings";
import UpdateLog from "../pages/UpdateLog";
import {isYouthOrg,moduleEnabled} from "../pages/orgMode";
import {YouthHome,YouthRoster,YouthActivities,YouthStatistics} from "../pages/YouthWorkspace";
import Terminal from "../pages/Terminal";

function LegacyEquipmentQR(){
  const session=useActiveOrg(),[params]=useSearchParams();
  if(params.get("oprema")&&mayView(session,"popisOpreme")&&mayView(session,"inventar"))return <Navigate replace to={`/app/${session.orgId}/popis-opreme?`+new URLSearchParams({oprema:params.get("oprema"),...(params.get("komad")?{komad:params.get("komad")}:{})})}/>;
  return <PermissionPage module="qrOprema"><EquipmentLabels/></PermissionPage>;
}
export default function AppOrgRoutes(props) {
  const session=useActiveOrg(),{orgId,role}=session;
  const {compact}=useMemberView(),youth=isYouthOrg(session);
  const elements={
    oglasnaPloca:<AnnouncementBoard/>,postavkeDrustva:<SocietySettings/>,
    kalendar:<FutureCalendar key="calendar"/>,najamDoma:<FutureCalendar key="rentals" rentals/>,preglediVozila:<VehicleChecks/>,prijedlozi:<Planning key="proposals" kind="prijedlozi"/>,zadaci:<Planning key="tasks" kind="zadaci"/>,popisOpreme:<EquipmentDirectory/>,qrOprema:<EquipmentLabels/>,gorivo:<Fuel/>,osobnaOprema:<ProtectiveGear/>,hidranti:<HydrantMap/>,
    dogadaji:youth?<YouthActivities key="activities"/>:<Dogadaji {...props}/>,oprema:<DogadajiOprema/>,aktivnosti:<DogadajiPopisAktivnosti {...props}/>,
    statistika:youth?<YouthStatistics/>:<Statistika/>,clanovi:youth?<YouthRoster key="all"/>:<Clanovi/>,podmladak:youth?<YouthRoster key="children" kind="children"/>:<Podmladak/>,vozila:<Vozila/>,kilometraza:<VehicleLedger key="mileage" module="kilometraza"/>,odrzavanjeVozila:<VehicleLedger key="maintenance" module="odrzavanjeVozila"/>,zaduzenja:<KnjigaZaduzenja {...props}/>,posudbe:<Posudbe/>,
    kontrolnaKnjiga:<KontrolnaKnjiga {...props}/>,inventar:<Inventura {...props}/>,atesti:<PregledOpremeAtesti/>,izvjestajiSjednica:youth?<YouthActivities key="reports" reports/>:<IzvjestajiSjednica/>,
  };
  return <Routes>
    <Route path="/" element={youth?<YouthHome/>:compact?<MemberHome key={orgId+":"+session.user?.uid}/>:role==="admin"?<Pocetna {...props}/>:<LimitedHome/>}/>
    {MODULES.map(([key,,path])=><Route key={key} path={path} element={!moduleEnabled(session.orgType,key)?<Navigate to={`/app/${orgId}`} replace/>:key==="terminal"?<Terminal/>:key==="qrOprema"?<LegacyEquipmentQR/>:<PermissionPage module={key}>{elements[key]}</PermissionPage>}/>)}
    <Route path="/obavijesti" element={session.active?<NotificationCenter/>:<Navigate to={`/app/${orgId}`} replace/>}/>
    <Route path="/mentori" element={youth?<PermissionPage module="clanovi"><YouthRoster key="mentors" kind="mentors"/></PermissionPage>:<Navigate to={`/app/${orgId}`} replace/>}/>
    <Route path="/natjecanja" element={youth?<PermissionPage module="dogadaji"><YouthActivities key="competitions" competition/></PermissionPage>:<Navigate to={`/app/${orgId}`} replace/>}/>
    <Route path="/intervencije" element={youth?<Navigate to={`/app/${orgId}`} replace/>:<PermissionPage module="dogadaji" interventionsOnly><Dogadaji key="interventions" {...props} interventionsOnly/></PermissionPage>}/>
    <Route path="/masovno-zaduzivanje" element={mayEdit(session,"zaduzenja")?<PermissionPage module="zaduzenja"><MasovnoZaduzenje {...props}/></PermissionPage>:<Navigate to={`/app/${orgId}/knjiga-zaduzenja`} replace/>}/>
    <Route path="/korisnici" element={role==="admin"?<Korisnici/>:<Navigate to={`/app/${orgId}`} replace/>}/>
    <Route path="/postavke-izvjesca" element={role==="admin"&&session.active?<ReportSettings key={orgId+":"+session.user?.uid}/>:<Navigate to={`/app/${orgId}`} replace/>}/>
    <Route path="/kategorije-opreme" element={mayView(session,"inventar")?<EquipmentCategories key={orgId+":"+session.user?.uid}/>:<Navigate to={`/app/${orgId}`} replace/>}/>
    <Route path="/azuriranja" element={role==="admin"&&session.active?<UpdateLog/>:<Navigate to={`/app/${orgId}`} replace/>}/>
    <Route path="/sigurnosne-kopije" element={role==="admin"&&session.active?<SigurnosneKopije key={orgId+":"+session.user?.uid}/>:<Navigate to={`/app/${orgId}`} replace/>}/>
    <Route path="*" element={<Navigate to={`/app/${orgId}`} replace/>}/>
  </Routes>;
}
