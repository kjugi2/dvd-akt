// src/components/AppOrgRoutes.jsx
import { Routes, Route, Navigate } from "react-router-dom";

import Pocetna from "../pages/Pocetna";
import Dogadaji from "../pages/Dogadaji";
import Statistika from "../pages/Statistika";
import Clanovi from "../pages/Clanovi";
import Vozila from "../pages/Vozila";
import KnjigaZaduzenja from "../pages/KnjigaZaduzenja";
import KontrolnaKnjiga from "../pages/KontrolnaKnjiga";
import Inventura from "../pages/Inventura";
import MasovnoZaduzenje from "../pages/MasovnoZaduzenje";
import DogadajiOprema from "../pages/DogadajiOprema";
import DogadajiPopisAktivnosti from "../pages/DogadajiPopisAktivnosti";
import IzvjestajiSjednica from "../pages/IzvjestajiSjednica";

// 🔥 NOVO
import PregledOpremeAtesti from "../pages/PregledOpremeAtesti";

export default function AppOrgRoutes({
  clanovi,
  setClanovi,
  vozila,
  setVozila,
  oprema,
  dogadaji,
  setDogadaji,
  skladiste,
  setSkladiste,
  zaduzenja,
  setZaduzenja,
}) {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <Pocetna
            clanovi={clanovi}
            vozila={vozila}
            oprema={oprema}
            dogadaji={dogadaji}
          />
        }
      />

      <Route
        path="/dogadaji"
        element={
          <Dogadaji
            dogadaji={dogadaji}
            setDogadaji={setDogadaji}
            clanovi={clanovi}
            vozila={vozila}
            oprema={oprema}
          />
        }
      />

      <Route path="/dogadaji-oprema" element={<DogadajiOprema />} />

      <Route
        path="/dogadaji-aktivnosti"
        element={
          <DogadajiPopisAktivnosti
            dogadaji={dogadaji}
            setDogadaji={setDogadaji}
          />
        }
      />

      <Route path="/statistika" element={<Statistika />} />
      <Route path="/clanovi" element={<Clanovi />} />
      <Route path="/vozila" element={<Vozila />} />

      <Route
        path="/knjiga-zaduzenja"
        element={
          <KnjigaZaduzenja
            clanovi={clanovi}
            skladiste={skladiste}
            setSkladiste={setSkladiste}
            zaduzenja={zaduzenja}
            setZaduzenja={setZaduzenja}
          />
        }
      />

      <Route
        path="/masovno-zaduzivanje"
        element={
          <MasovnoZaduzenje
            clanovi={clanovi}
            skladiste={skladiste}
            zaduzenja={zaduzenja}
            setZaduzenja={setZaduzenja}
          />
        }
      />

      <Route
        path="/kontrolna-knjiga"
        element={<KontrolnaKnjiga clanovi={clanovi} />}
      />

      <Route path="/inventura" element={<Inventura vozila={vozila} clanovi={clanovi} />} />

      {/* 🔥 NOVA STRANICA */}
      <Route path="/atesti" element={<PregledOpremeAtesti />} />

      <Route path="/izvjestaji-sjednica" element={<IzvjestajiSjednica />} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}