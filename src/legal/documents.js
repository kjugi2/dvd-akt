export const LEGAL_VERSION = "2026-12-23-nacrt1";
// Enable only after the actual retention, subprocessors and legal documents are reviewed and a new version is issued.
export const LEGAL_ACCEPTANCE_REQUIRED = false;
export const LEGAL_DATE = "23. prosinca 2026.";
export const PROVIDER = {name:"kTech, obrt za proizvodnju i usluge",owner:"Karlo Jugec",address:"Rovno 28",oib:"14285648791",email:"firetrack@ktech.hr"};
const provider = PROVIDER.name + ", vl. " + PROVIDER.owner + ", " + PROVIDER.address + ", OIB " + PROVIDER.oib;
export const TERMS = {
 title:"Uvjeti korištenja", intro:"Uvjeti korištenja aplikacije FireTrack za vatrogasna društva i njihove ovlaštene korisnike.",
 sections:[
 ["1. Pružatelj usluge i primjena",[
  "FireTrack pruža "+provider+". Kontakt: "+PROVIDER.email+". Ovi uvjeti primjenjuju se na korištenje aplikacije. Društvo koje ugovara uslugu mora zastupati osoba ovlaštena za zastupanje. Prihvaćanjem uvjeta pojedinačni korisnik potvrđuje pravila uporabe; time ne potpisuje automatski ugovor u ime DVD-a.",
  "Za obradu podataka članova društva dodatno se sklapa ugovor o obradi podataka između pružatelja i ovlaštenog predstavnika društva."
 ]],
 ["2. Namjena i ograničenja aplikacije",[
  "FireTrack služi administrativnoj evidenciji članova, aktivnosti, intervencija, vozila, opreme i organizacijskih poslova. Nije sustav za hitno uzbunjivanje, zapovijedanje intervencijama, dojavu na broj 112 ili 193, navigaciju u hitnim situacijama niti zamjena za službene sustave, propisane evidencije, stručne procjene ili provjere opreme.",
  "Društvo je dužno održavati neovisne operativne postupke i provjeravati točnost podataka. Odluke bitne za sigurnost osoba, tehničku ispravnost ili operativnu spremnost ne smiju se temeljiti isključivo na aplikaciji."
 ]],
 ["3. Registracija, računi i dopuštena uporaba",[
  "Pristup društvu odobrava ovlašteni administrator. Korisnik mora upotrebljavati vlastiti račun, štititi pristupne podatke, spriječiti neovlašteni pristup uređaju i odmah prijaviti sumnju na zlouporabu. Zabranjeno je dijeljenje računa, zaobilaženje dozvola, neovlašteno pregledavanje drugih društava, ometanje rada sustava i unošenje nezakonitog sadržaja.",
  "Društvo odgovara za zakonitost i točnost podataka koje unosi, raspodjelu korisničkih ovlasti te pravodobno ukidanje pristupa osobama koje više nisu ovlaštene. Korisnici ne smiju unositi nepotrebne osobne podatke ili dijeliti izvezene evidencije neovlaštenim osobama.",
  "Pružatelj može razmjerno ograničiti pristup pri osnovanoj sumnji na zlouporabu ili sigurnosni incident, uz obavještavanje društva kada je to moguće i prikladno."
 ]],
 ["4. Dostupnost, održavanje i sigurnosne kopije",[
  "U sadašnjoj fazi FireTrack je besplatan i u razvoju. Usluga nema ugovorenu razinu stalne dostupnosti, vrijeme otklanjanja greške ili zajamčeno vrijeme povrata podataka. Mogući su prekidi, greške, promjene funkcionalnosti i razdoblja održavanja.",
  "Društvo je dužno redovito izvoziti sigurnosne kopije važnih evidencija u raspoloživim formatima, čuvati ih na sigurnom mjestu pod svojom kontrolom i provjeravati njihovu čitljivost. Izvoz za čitanje nije nužno potpuna sigurnosna kopija baze koja se može automatski obnoviti.",
  "Pružatelj primjenjuje te održava odgovarajuće tehničke i organizacijske mjere prema razini rizika te postupa prema primjenjivim obvezama povrata dostupnosti i zaštite podataka. Obveza društva da izradi vlastite kopije ne oslobađa pružatelja njegovih zakonskih obveza.",
  "Pružatelj će u razumnom roku obavijestiti društvo o poznatim važnim prekidima ili incidentima kad je to moguće, poduzeti razumne mjere za ograničavanje posljedica te surađivati pri oporavku."
 ]],
 ["5. Prihvaćanje poznatih rizika i ograničenje odgovornosti",[
  "Korisnik je upoznat s rizicima korištenja internetske usluge: prekid internetske veze, nedostupnost vanjske infrastrukture, programske pogreške, kibernetički incidenti, gubitak uređaja ili pristupnih podataka te mogući gubitak ili oštećenje evidencije. Prihvaćanje tih rizika nije odricanje od zakonskih prava ili od odgovornosti pružatelja koju zakon ne dopušta isključiti.",
  "U opsegu dopuštenom primjenjivim pravom, pružatelj ne odgovara za štetu prouzročenu isključivo nezakonitim ili nepravilnim postupanjem korisnika ili društva, neovlaštenim dijeljenjem pristupnih podataka, neispravnim podatkom koji je društvo unijelo, ili neizvršavanjem korisnikovih obveza kada je time prouzročena šteta.",
  "U dopuštenom opsegu, kod obične nepažnje ugovorna odgovornost pružatelja ograničena je na izravnu, dokazanu i razumno predvidivu štetu. Isključuju se posredne štete i izmakla korist u mjeri u kojoj je takvo ograničenje pravno valjano, razmjerno i primjenjivo na konkretni slučaj.",
  "Ništa u ovim uvjetima ne isključuje ili ograničava odgovornost za namjeru, krajnju nepažnju, štetu ili povredu prava za koju obvezni propisi ne dopuštaju ograničenje, uključujući primjenjivu odgovornost prema GDPR-u. Odredbe nisu osnova za uskraćivanje zakonskih prava ispitanika ili potrošača."
 ]],
 ["6. Viša sila i vanjski pružatelji",[
  "Pružatelj se može osloboditi odgovornosti za neispunjenje ili zakašnjenje u mjeri u kojoj dokaže da je uzrok bio izvanredan, vanjski i nepredvidiv događaj nastao nakon ugovaranja koji nije mogao spriječiti, otkloniti ili izbjeći. Mogući primjeri su prirodne katastrofe, prekidi kritične infrastrukture ili izvanredni kibernetički napadi, samo ako su ispunjeni navedeni uvjeti.",
  "Običan programski kvar, nedostatno održavanje ili napad koji se mogao razumno spriječiti nisu automatski viša sila. Pružatelj će poduzeti razumne mjere za ublažavanje posljedica, obavještavanje društva i obnovu usluge. Samo korištenje vanjskih servisa ne oslobađa pružatelja zakonskih obveza."
 ]],
 ["7. Cijena, promjene i prestanak usluge",[
  "U sadašnjoj fazi korištenje FireTracka je besplatno. Buduća naplata zahtijeva prethodno priopćene uvjete i cijenu te pristanak ovlaštenog predstavnika društva. Ne nastaje obveza plaćanja retroaktivno samim prihvaćanjem ovih uvjeta.",
  "Pružatelj može prilagoditi ili prestati pružati uslugu uz razuman rok obavijesti, osim kad opravdani hitni sigurnosni ili zakonski razlozi zahtijevaju neposrednu mjeru. Kod planiranog prestanka društvu se omogućava razuman rok za izvoz podataka i dogovara njihovo vraćanje ili brisanje prema ugovoru o obradi.",
  "Korisnik ima pravo prestati koristiti aplikaciju. Isključenje računa ne znači automatsko brisanje svih članovih evidencija koje društvo zakonito mora čuvati. Bitne promjene uvjeta objavljuju se s novom verzijom i traži se ponovno prihvaćanje prije nastavka uporabe."
 ]],
 ["8. Pravo, prigovori i kontakt",[
  "Primjenjuje se pravo Republike Hrvatske i obvezno primjenjivo pravo Europske unije. Sporovi se prvenstveno pokušavaju riješiti dogovorom, a ako to nije moguće pred zakonski nadležnim sudom, uz očuvanje prisilnih prava korisnika. Prigovori i sigurnosne prijave mogu se poslati na "+PROVIDER.email+"."
 ]]
 ]
};
export const PRIVACY = {
 title:"Politika privatnosti", intro:"Informacije o obradi osobnih podataka u FireTracku. Politika privatnosti nije opća privola za obradu osobnih podataka.",
 sections:[
 ["1. Tko obrađuje osobne podatke",[
  "Pružatelj FireTracka: "+provider+". Za pitanja privatnosti i sigurnosne incidente: "+PROVIDER.email+".",
  "Za svrhe vlastitog upravljanja uslugom, računa, tehničke sigurnosti i pravne zaštite kTech djeluje kao voditelj obrade u opsegu u kojem određuje svrhe i sredstva obrade. Vatrogasno društvo koje vodi evidencije svojih članova u pravilu je voditelj obrade tih evidencija; kTech obrađuje te podatke kao izvršitelj prema ugovoru i dokumentiranim uputama društva. Odgovarajuća uloga ovisi o stvarnim okolnostima."
 ]],
 ["2. Podaci i svrhe",[
  "Račun: identifikator korisnika, e-mail, način prijave, potvrda e-maila, ovlasti, povezivanje s članom i zapisi prijava odnosno upravljanja pristupom; služe autentifikaciji, kontroli pristupa, zaštiti sustava i dokazivanju prihvaćanja uvjeta. Firebase Authentication upravlja vjerodajnicama i sesijom. FireTrack ne pohranjuje izvornu lozinku u članske evidencije.",
  "Evidencije društva mogu sadržavati ime, prezime, kontaktne podatke, adresu i druge podatke koje društvo zakonito unese, datum rođenja, OIB, članstvo, čin, dužnosti, specijalnosti, sudjelovanja i vrijeme aktivnosti, zaduženja opreme, fotografije, napomene, datume i valjanost liječničkog pregleda te podatke djece i mladeži. Svrhe određuje društvo u skladu sa svojim obvezama i zakonitim djelatnostima. Društvo mora svesti podatke na potrebnu mjeru, osobito kod djece i zdravstvenih podataka.",
  "Tehnički podaci: zapisi povezani sa sigurnošću, identifikator računa, vremenske oznake i mrežni podaci koje obrađuju korištene usluge. Za Google prijavu obrađuju se identifikatori računa i osnovni profil koje dostavi Google, u potrebnom opsegu. Ne tražimo pristup sadržaju Gmaila."
 ]],
 ["3. Pravne osnove",[
  "Za obradu za koju je kTech voditelj osnova se određuje prema svrsi: pružanje ugovorene usluge ili postupci prije ugovaranja, ispunjenje pravnih obveza i legitimni interesi sigurnosti sustava te zaštite i obrane pravnih zahtjeva, uz odgovarajuću procjenu interesa.",
  "Za evidencije DVD-a društvo određuje primjenjivu pravnu osnovu prema članku 6. GDPR-a, a za zdravstvene podatke i odgovarajući uvjet iz članka 9. GDPR-a. Društvo osigurava potrebne obavijesti osobama, uključujući roditelje ili skrbnike kada je primjenjivo. Prihvat uvjeta ne zamjenjuje potrebnu pravnu osnovu ili zasebnu valjanu privolu."
 ]],
 ["4. Primatelji i obrada izvan EGP-a",[
  "Pristup je namijenjen pojedinim ovlaštenim korisnicima prema dodijeljenim dozvolama, ovlaštenim administratorima društva te ovlaštenom tehničkom administratoru pružatelja u potrebnom opsegu. Usluga koristi Google Firebase za autentifikaciju, bazu podataka i hosting. Ako se koristi Google prijava, dio obrade provodi Google kao pružatelj identiteta prema svojim pravilima. Pri kartografskim prikazima vanjski pružatelji prikaza karte mogu obrađivati tehničke podatke potrebne za isporuku karte.",
  "Lokacije obrade, ugovorni podizvršitelji i mehanizmi eventualnih prijenosa izvan EGP-a moraju biti utvrđeni prema stvarnoj konfiguraciji i ugovorima s pružateljima usluga. Društvu se prije povjeravanja podataka daje popis podizvršitelja i informacije o primjenjivim zaštitnim mjerama; prijenosi se ne smiju provoditi bez odgovarajućeg pravnog temelja i mjera prema poglavlju V. GDPR-a.",
  "Vanjski pružatelji mogu imati vlastite obavijesti o privatnosti, uključujući Firebase: https://firebase.google.com/support/privacy i Google: https://policies.google.com/privacy."
 ]],
 ["5. Čuvanje, izvoz i brisanje",[
  "Evidencije društva čuvaju se dok je to potrebno prema dokumentiranim uputama društva, zakonskim obvezama i određenoj svrsi. Nakon završetka suradnje društvo određuje vraćanje ili brisanje, uz iznimke propisane zakonom. Sigurnosne kopije koje društvo preuzme čuva pod vlastitom kontrolom.",
  "Podaci o računu čuvaju se dok je račun potreban za uslugu; zapisi o prihvaćanju uvjeta, sigurnosti i pristupu zadržavaju se koliko je razmjerno potrebno za dokazivanje, sigurnost, zakonske obveze i pravne zahtjeve. Rokovi i ciklusi brisanja moraju se odrediti prema stvarnim vrstama zapisa i dogovoriti s društvom. Isključenje računa nije jednako brisanju podataka."
 ]],
 ["6. Sigurnost i pohrana na uređaju",[
  "Aplikacija ima autentifikaciju, kontrolu pristupa po društvu i korisničke dozvole, te automatsku odjavu zbog neaktivnosti. Korisnik može na mobilnom uređaju zatražiti zadržavanje sesije, ali se zadano ne pohranjuje lozinka u FireTracku. Lokalna pohrana preglednika koristi se za sesiju, odabranu temu, pamćenje uređaja i praćenje neaktivnosti. Korisnik na zajedničkom uređaju treba odabrati odjavu i ne uključivati pamćenje uređaja.",
  "Nijedna mjera nije apsolutno jamstvo protiv svih incidenata. Pružatelj i društvo provode odgovarajuće mjere prema rizicima, provjeravaju ovlasti, štite izvode i prijavljuju povrede podataka prema primjenjivim propisima."
 ]],
 ["7. Prava i kontakt",[
  "Ovisno o primjenjivoj pravnoj osnovi i okolnostima, osoba može zatražiti pristup podacima, ispravak, brisanje, ograničenje obrade, prenosivost, uložiti prigovor ili povući privolu kad se obrada temelji na privoli. Povlačenje ne utječe na zakonitost ranije obrade.",
  "Za evidencije članstva obratite se svome DVD-u kao voditelju obrade. Za obradu kojom samostalno upravlja kTech ili za sigurnosne prijave obratite se na "+PROVIDER.email+". Zahtjev koji se odnosi na evidencije društva kTech prosljeđuje nadležnom voditelju i pruža mu pomoć. Nadležno nadzorno tijelo u Hrvatskoj je Agencija za zaštitu osobnih podataka (https://azop.hr/)."
 ]]
 ]
};
export const DPA = {
 title:"Ugovor o obradi osobnih podataka", intro:"Predložak za sklapanje između pružatelja FireTracka i pojedinog DVD-a. Ne nastaje potpisivanjem korisničkih uvjeta; popunjava i odobrava ga ovlašteni predstavnik društva.",
 sections:[
 ["1. Ugovorne strane",[
  "Izvršitelj obrade: "+provider+", kontakt: "+PROVIDER.email+".",
  "Voditelj obrade: __________________________________ (puni naziv DVD-a, sjedište, OIB, ovlašteni predstavnik, kontakt za privatnost).",
  "Datum sklapanja: __________. Ugovor vrijedi dok izvršitelj obrađuje osobne podatke prema uputama voditelja, uključujući razdoblje ugovorenog povrata ili brisanja."
 ]],
 ["2. Predmet, trajanje, priroda i svrha",[
  "Predmet je pružanje aplikacije FireTrack za evidencije DVD-a. Obrada može obuhvaćati unos, pohranu, prikaz, organiziranje, izvoz, ispravak, ograničenje i brisanje podataka te tehničku podršku i održavanje u skladu s dokumentiranim uputama voditelja.",
  "Ispitanici: članovi DVD-a, operativni i neoperativni članovi, djeca i mladež, zaposlenici, korisnici računa te druge osobe koje voditelj opravdano evidentira. Podaci: identitet, kontakti, datum rođenja, OIB, članstvo, dužnosti, aktivnosti i vrijeme sudjelovanja, zaduženja, evidencije vozila i opreme, dokumenti i fotografije, te podaci o liječničkim pregledima kao posebna kategorija kada su stvarno potrebni. Voditelj mora utvrditi svrhe, pravne osnove, rokove, obujam i dopuštene kategorije."
 ]],
 ["3. Dokumentirane upute, povjerljivost i sigurnost",[
  "Izvršitelj obrađuje podatke samo prema dokumentiranim zakonitim uputama voditelja, uključujući eventualni prijenos izvan EGP-a, osim ako primjenjivi zakon zahtijeva drukčije. Prije takve obvezne obrade obavještava voditelja, osim kada zakon zabranjuje obavijest. Ako smatra da uputa krši propise o zaštiti podataka, odmah obavještava voditelja.",
  "Izvršitelj osigurava povjerljivost ovlaštenih osoba i odgovarajuće mjere sigurnosti prema članku 32. GDPR-a. Ugovorne strane prije rada potvrđuju tehnički prilog: autentifikaciju, autorizaciju po DVD-u, ograničavanje administratorskih prava, sigurnosno zapisivanje, ažuriranja, kopije, obnovu, testiranje, upravljanje incidentima i stvarnu lokaciju obrade. Voditelj redovito kontrolira korisničke ovlasti i sigurnost vlastitih izvoza."
 ]],
 ["4. Podizvršitelji i prijenosi",[
  "Voditelj daje opće pisano odobrenje za podizvršitelje navedene u potpisanom Prilogu 1. Izvršitelj unaprijed obavještava voditelja o planiranim dodavanjima ili zamjenama i pruža mogućnost prigovora. Na podizvršitelja se ugovorom prenose odgovarajuće obveze zaštite podataka; izvršitelj ostaje odgovoran voditelju za obveze podizvršitelja u skladu s GDPR-om.",
  "Prilog 1: prije potpisa navesti konkretne ugovorne subjekte i usluge Google Firebasea, eventualne druge podizvršitelje, stvarne lokacije obrade i zaštitne mjere prijenosa. Izvršitelj ne smije koristiti nenavedene podizvršitelje ili provoditi neprikladne prijenose bez odgovarajućeg postupka odobravanja."
 ]],
 ["5. Prava ispitanika, povrede i suradnja",[
  "Izvršitelj prema prirodi obrade i raspoloživim informacijama pomaže voditelju u odgovaranju na zahtjeve ispitanika i ispunjavanju obveza iz članaka 32. do 36. GDPR-a, uključujući procjenu učinka kada je potrebna.",
  "Izvršitelj bez nepotrebnog odgađanja obavještava voditelja nakon saznanja o povredi osobnih podataka te dostavlja raspoložive informacije o prirodi povrede, kategorijama podataka, mogućim posljedicama i poduzetim mjerama. Voditelj procjenjuje obvezu prijave nadzornom tijelu i obavještavanja ispitanika, a izvršitelj mu pomaže. Obje strane dokumentiraju i ograničavaju posljedice incidenta."
 ]],
 ["6. Povrat, brisanje i provjera usklađenosti",[
  "Po završetku usluge izvršitelj prema izboru voditelja vraća ili briše sve osobne podatke i briše postojeće kopije, osim ako zakon zahtijeva pohranu. U Prilogu 2 dogovaraju se format povrata podataka, rok izvoza i brisanja, politika sigurnosnih kopija i posebni zakonski rokovi. Voditelj ima odgovarajuću mogućnost izvoza svojih podataka.",
  "Izvršitelj voditelju stavlja na raspolaganje informacije potrebne za dokazivanje ispunjenja članka 28. GDPR-a te omogućuje i doprinosi revizijama, uključujući inspekcije koje provodi voditelj ili njegov ovlašteni revizor, uz razumne mjere sigurnosti, povjerljivosti i zaštite prava drugih društava."
 ]],
 ["7. Odgovornost i potpisi",[
  "Odgovornost se određuje prema ovom ugovoru, ugovorenim uvjetima usluge i obveznim propisima, posebno članku 82. GDPR-a. Odredbe uvjeta usluge ne mogu zamijeniti ili ograničiti obveze izvršitelja prema članku 28. niti prava ispitanika. U slučaju sukoba ovaj ugovor ima prednost u pitanjima obrade osobnih podataka.",
  "Potpis ovlaštene osobe DVD-a: ____________________     Datum: __________",
  "Potpis kTech: ____________________     Datum: __________"
 ]],
 ["Prilozi za obveznu provjeru prije potpisa",[
  "Prilog 1: popis stvarnih podizvršitelja, usluge, zemlje obrade i međunarodni prijenosi; potvrditi važeće Googleove ugovorne uvjete.",
  "Prilog 2: konkretni sigurnosni postupci, plan oporavka i kopija, dogovoreni rokovi čuvanja, izvoza, povrata i brisanja te kontaktne osobe za incidente. Ne označavati planiranu funkcionalnost kao već uvedenu."
 ]]
 ]
};
