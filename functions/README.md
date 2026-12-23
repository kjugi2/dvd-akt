# FireTrack — trajno brisanje društva

Funkcija `deleteFireTrackOrg` radi samo za UID SuperAdmina iz sigurnosnih pravila,
na društvu koje je deaktivirano, uz svježu prijavu (10 minuta), točan naziv i
potvrdu. Firestore transakcija zaključava društvo kroz stanje `deleting`.
Pokretanje i stanje oporavka čuvaju se izvan stabla društva, u `orgDeletionJobs`.
Korisnički indeksi s točnim `orgId` čiste se transakcijski; Admin SDK rekurzivno
briše cijelu putanju društva, uključujući nepoznate podkolekcije i podkolekcije
bez roditeljskog dokumenta. Firebase Authentication računi se namjerno ne brišu.
Nakon uspjeha ostaje samo minimalni zapis brisanja (ID društva u putanji, UID
SuperAdmina, vrijeme, broj pokušaja), bez imena društva ili evidencija, radi
sprječavanja ponovne uporabe ID-a. Ako dođe do prekida radnju je moguće nastaviti,
nakon što prethodni pokušaj istekne; djelomično brisanje se ne može poništiti.

Prije brisanja UI nudi ZIP sigurnosnu kopiju poznatih FireTrack evidencija.
Automatski povrat nije implementiran; kopija nije šifrirana.
Fotografije aplikacije trenutno su Firestore dokumenti, ne Cloud Storage objekti.

## Provjera bez stvarne baze (iz korijena projekta)

```powershell
npm.cmd ci --prefix functions
firebase.cmd emulators:exec --config firebase.rules-test.json --only firestore --project demo-firetrack "node functions/tests/org-deletion-firestore.test.mjs"
```

Test koristi emulator i demo projekt. Nikada ga ne pokretati protiv produkcije.

## Objava

Objava Cloud Functions zahtijeva Firebase Blaze paket (obračun prema potrošnji).
Ne aktivirati naplatu i ne objavljivati funkciju bez potvrde vlasnika projekta.
Prvo objaviti ažurirana Firestore pravila, zatim funkciju i tek nakon toga frontend.
Nova pravila sprečavaju klijentsko brisanje samo roditeljskog dokumenta i ponovno
aktiviranje tijekom brisanja. Funkcija nije potrebna za ostale FireTrack module.

```powershell
firebase.cmd deploy --only firestore:rules --project firetrack-d9b65
firebase.cmd deploy --only functions:deleteFireTrackOrg --project firetrack-d9b65
npm.cmd run build
firebase.cmd deploy --only hosting --project firetrack-d9b65
```

Ne koristiti stvarne podatke za probno brisanje. Prvo kreirati zasebno testno
društvo bez stvarnih korisnika, deaktivirati ga, provjeriti backup, pa obrisati.

## Mobilne obavijesti (FCM)

Firebase Console → Project settings → Cloud Messaging → Web Push certificates:
generiraj ili preuzmi postojeći javni VAPID ključ. U lokalni `.env.local` dodaj
`VITE_FIREBASE_VAPID_KEY=...`. Nikad ne stavljaj privatni ključ u frontend.
Potrebni su aktivni Cloud Messaging API, Cloud Scheduler i Blaze paket.
Automatski dnevni pregled u 08:00 (Europe/Zagreb) i obavijest o novom dodijeljenom
zadatku. Rokovi 30/7/1/0 dana unaprijed; planirane aktivnosti i zadaci danas/sutra.
Obavijesti su informativne, nisu sustav uzbunjivanja. FCM ne jamči dostavu.
Token, UID, DVD i postavke nalaze se u privatnoj kolekciji pushDevices; neaktivne
registracije istječu nakon 60 dana i dnevni posao ih briše. Ručna odjava pokušava
ugasiti registraciju; automatski istek sesije ne ukida dobrovoljne obavijesti.
Na zaključanom zaslonu nema sadržaja evidencije.

```powershell
npm.cmd ci
npm.cmd ci --prefix functions
node --test tests/pwa.test.mjs functions/tests/push-notifications.test.mjs
firebase.cmd deploy --only firestore:rules --project firetrack-d9b65
firebase.cmd deploy --only functions:setFireTrackPushDevice,functions:removeFireTrackPushDevice,functions:testFireTrackPushDevice,functions:notifyFireTrackTask,functions:remindFireTrackDaily --project firetrack-d9b65
npm.cmd run build
firebase.cmd deploy --only hosting:firetrack-hr --project firetrack-d9b65
```

Prvo potvrdi troškove i postavi upozorenja naplate. Na stvarnom Androidu i iPhoneu
testiraj uključivanje, testnu poruku dok je aplikacija zatvorena, isključivanje
i promjenu prava korisnika. iPhone zahtijeva instalaciju na početni zaslon.
