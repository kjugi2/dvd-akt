// src/components/AppOrgRoutes.jsx
import { Routes, Route, Navigate } from "react-router-dom";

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
import EquipmentLabels from "../pages/EquipmentLabels";
import Fuel from "../pages/Fuel";
import ProtectiveGear from "../pages/ProtectiveGear";
import HydrantMap from "../pages/HydrantMap";
import Korisnici from "../pages/Korisnici";
import SigurnosneKopije from "../pages/SigurnosneKopije";

export default function AppOrgRoutes(props) {
  const session=useActiveOrg(),{orgId,role}=session;
  const elements={
    kalendar:<FutureCalendar key="calendar"/>,najamDoma:<FutureCalendar key="rentals" rentals/>,preglediVozila:<VehicleChecks/>,qrOprema:<EquipmentLabels/>,gorivo:<Fuel/>,osobnaOprema:<ProtectiveGear/>,hidranti:<HydrantMap/>,
    dogadaji:<Dogadaji {...props}/>,oprema:<DogadajiOprema/>,aktivnosti:<DogadajiPopisAktivnosti {...props}/>,
    statistika:<Statistika/>,clanovi:<Clanovi/>,podmladak:<Podmladak/>,vozila:<Vozila/>,kilometraza:<VehicleLedger key="mileage" module="kilometraza"/>,odrzavanjeVozila:<VehicleLedger key="maintenance" module="odrzavanjeVozila"/>,zaduzenja:<KnjigaZaduzenja {...props}/>,posudbe:<Posudbe/>,
    kontrolnaKnjiga:<KontrolnaKnjiga {...props}/>,inventar:<Inventura {...props}/>,atesti:<PregledOpremeAtesti/>,izvjestajiSjednica:<IzvjestajiSjednica/>,
  };
  return <Routes>
    <Route path="/" element={role==="admin"?<Pocetna {...props}/>:<LimitedHome/>}/>
    {MODULES.map(([key,,path])=><Route key={key} path={path} element={<PermissionPage module={key}>{elements[key]}</PermissionPage>}/>)}
    <Route path="/masovno-zaduzivanje" element={mayEdit(session,"zaduzenja")?<PermissionPage module="zaduzenja"><MasovnoZaduzenje {...props}/></PermissionPage>:<Navigate to={`/app/${orgId}/knjiga-zaduzenja`} replace/>}/>
    <Route path="/korisnici" element={role==="admin"?<Korisnici/>:<Navigate to={`/app/${orgId}`} replace/>}/>
    <Route path="/sigurnosne-kopije" element={role==="admin"&&session.active?<SigurnosneKopije key={orgId+":"+session.user?.uid}/>:<Navigate to={`/app/${orgId}`} replace/>}/>
    <Route path="*" element={<Navigate to={`/app/${orgId}`} replace/>}/>
  </Routes>;
}
