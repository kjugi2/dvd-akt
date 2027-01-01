// Dnevnik funkcionalnih izmjena aplikacije, a ne zapis aktivnosti korisnika.
// Pri svakoj nadogradnji dodati novu stavku na vrh ili dopuniti aktualni datum.
// U zapis ne stavljati osobne podatke, ključeve ni detalje konfiguracije.
export const UPDATE_LOG = [
  {date:"2027-01-02",title:"Izravno upravljanje opremom",changes:[
    "Dodano: uređivanje inventarskih stavki izravno u kartonu Popisa opreme, bez odlaska u inventuru.",
    "Dodano: administratorsko uklanjanje pogrešno unesenih stavki uz potvrdu i provjeru povezanih evidencija; dodijeljene oznake i povijesni zapisi ostaju sačuvani.",
    "Dodano: filtriranje popisa po lokacijama, svim vozilima ili pojedinačnom vozilu.",
    "Ispravljeno: prikaz i pretraživanje serijskog broja inventarske stavke."
  ]},
  {date:"2027-01-01",title:"Inventura i administracija",changes:[
    "Dodano: Dnevnik ažuriranja za administratore i SuperAdmina.",
    "Dodano: Oprema → Kategorija opreme; dodavanje, preimenovanje, skrivanje i vraćanje kategorija, povezanih s inventarnim brojevima.",
    "Povezano: odabir opreme u događajima iz inventara; stara kartica Događaji – Oprema skrivena je iz izbornika, a povijesni zapisi ostaju.",
    "Dodano: brzi unos imovine, automatski, ručni ili naknadni inventarni brojevi.",
    "Dodano: prilagodljivi prefiksi inventarnih brojeva po kategorijama i društvima, uključujući numeriranje bez prefiksa.",
    "Dodano: prijedlozi naziva i kategorija na temelju postojećeg inventara društva.",
    "Dodano: pojedinačno uređivanje lokacija i pozicija opreme te povijest premještanja.",
    "Poboljšano: nazivi spremnika u vozilima (boksovi), mobilni prikaz i provjere ovlasti pri izmjeni članova.",
    "Ispravljeno: brojač inventarnih oznaka bez prefiksa."
  ]},
  {date:"2026-12-29",title:"Društva, članstva i podmladak",changes:[
    "Dodano: samostalno radno okruženje za podmladak i mladež.",
    "Dodano: višestruko članstvo u DVD-ovima i odvojene dozvole za svako društvo.",
    "Dodano: promjena društva i odabir primarnog DVD-a u Mojem profilu."
  ]},
  {date:"2026-12-28",title:"Članski prikaz i oprema",changes:[
    "Poboljšano: čitljivost kartica popisa opreme u svijetloj i tamnoj temi.",
    "Poboljšano: pojednostavljeni prikaz na mobitelima uz pamćenje osobnog izbora.",
    "Ažurirano: upravljanje SuperAdmin pristupom."
  ]},
  {date:"2026-12-26",title:"Dozvole, obavijesti i mobilna aplikacija",changes:[
    "Dodano: jednostavan članski prikaz i osobni raspored prečaca.",
    "Dodano: operativne obavijesti zapovjedniku, spremištaru i odabranim članovima.",
    "Poboljšano: odabir korisničkih dozvola."
  ]},
  {date:"2026-12-25",title:"Terminal spremišta",changes:[
    "Dodano: terminal spremišta, brzi unos i evidencija prisutnosti.",
    "Poboljšano: grupiranje radnji terminala, sklopljen izbornik pri prijavi i preglednost gumba u obje teme."
  ]},
  {date:"2026-12-24",title:"Komunikacija, profil i intervencije",changes:[
    "Dodano: postavke društva, oglasna ploča i centar obavijesti.",
    "Dodano: uređivanje osobnih podataka i profilne fotografije uz obavijesti administratoru.",
    "Dodano: zaključavanje intervencija i zaseban pregled intervencija u izborniku.",
    "Poboljšano: ikone izbornika, kontrole profila i raspored sljedećih termina."
  ]},
  {date:"2026-12-23",title:"PWA, izvješća i prijava",changes:[
    "Dodano: instalacijska podrška za mobilnu aplikaciju, sigurna ažuriranja i obavijesti uz privolu.",
    "Dodano: povezivanje centralnog popisa opreme i QR kartona s prijedlozima i zadacima.",
    "Poboljšano: PDF izvješća događaja s adresom, logotipom DVD-a i potpisima.",
    "Poboljšano: prijava, osobni profil, pravni dokumenti i prikaz na manjim ekranima."
  ]},
  {date:"2026-12-22",title:"Proširenje operativnih modula",changes:[
    "Dodano: kalendar, najam doma, kontrolne liste, QR oznake, gorivo, osobni kartoni opreme i hidrantska mreža.",
    "Dodano: podaci o intervencijama, dojavnice, fotografije, hijerarhija vrsta intervencija i PDF izvješća.",
    "Dodano: tehnički podaci i fotografije vozila, specijalnosti i dužnosti članova.",
    "Poboljšano: upravljanje društvima, računi korisnika i sigurnost sesije."
  ]},
  {date:"2026-12-21",title:"Upravljanje, vozila i sigurnosne kopije",changes:[
    "Dodano: lokalne sigurnosne kopije i izvoz odabranih evidencija u Excel/JSON.",
    "Dodano: kilometar knjižica i održavanje vozila.",
    "Poboljšano: grupirani izbornik, teme, zaglavlje, SuperAdmin i upravljanje korisnicima."
  ]},
  {date:"2026-12-20",title:"Povezane evidencije i modernizacija",changes:[
    "Dodano: pojedinačna prisutnost, uvoz članova i masovni unos datuma liječničkog pregleda.",
    "Dodano: granularne korisničke dozvole, povezanost opreme, zaduženja, posudbi i kontrolne knjige.",
    "Dodano: praćenje operativne spremnosti, kvarova i popravaka, vožnji i posudbi.",
    "Poboljšano: članovi, vozila, statistika, izvješća, početna stranica i mobilna navigacija."
  ]},
  {date:"2026-12-19",title:"Godišnja inventura",changes:[
    "Dodano: inventura s inventarnim brojevima, lokacijama i stvarnim vozilima društva.",
    "Dodano: godišnje provođenje, zaključavanje, arhiva, usporedba i pregled ranijih inventura.",
    "Dodano: spremanje inventure u Firestore i nepromjenjive povijesne snimke.",
    "Poboljšano: sigurnosna pravila, provjere pristupa i zaštita od dvostrukih inventarnih brojeva."
  ]}
];

export function filterUpdates(query, entries=UPDATE_LOG){
  const q=String(query||"").trim().toLocaleLowerCase("hr-HR");
  const normalize=value=>value.toLocaleLowerCase("hr-HR");
  return entries.filter(entry=>!q||[entry.date,entry.title,...entry.changes].some(value=>normalize(value).includes(q)))
    .slice().sort((a,b)=>b.date.localeCompare(a.date));
}
export function localUpdateDate(date){
  const [year,month,day]=date.split("-");
  return Number(day)+". "+Number(month)+". "+year+".";
}
