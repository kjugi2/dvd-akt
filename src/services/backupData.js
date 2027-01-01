import {eventInventoryId,eventEquipmentName} from "../pages/eventEquipment.js";
import {eventGroup,eventGroupLabel} from "../pages/dogadajiUtils.js";
import {displayMemberRole} from "../pages/clanoviUtils.js";
import {INTERVENTION_CATALOG_ID,interventionCatalogState,interventionChildren} from "../pages/interventionCatalog.js";
// Fixed allowlist: the caller can never supply an arbitrary Firestore path.
export const BACKUP_GROUPS = Object.freeze([
  {key:"clanovi",label:"Članovi",description:"Osobni podaci, liječnički pregledi, dužnosti, podmladak i mladež.",collections:["clanovi"]},
  {key:"dogadaji",label:"Događaji i intervencije",description:"Sve aktivnosti, sudionici, pojedinačna vremena i fotografije.",collections:["dogadaji"]},
  {key:"katalozi",label:"Katalozi događaja",description:"Popis aktivnosti, kategorije i oprema za događaje.",collections:["aktivnostiKategorije","aktivnosti","oprema"]},
  {key:"vozila",label:"Vozila",description:"Podaci, fotografije, izlasci, servisi i kvarovi vozila.",collections:["vozila"]},
  {key:"kilometraza",label:"Kilometar knjižica",description:"Ručni zapisi vožnji i sažeci kilometara. Operativni izlasci nalaze se u evidenciji vozila.",collections:["kilometraza","kilometrazaStanje"]},
  {key:"odrzavanje",label:"Održavanje vozila",description:"Servisi, troškovi, planovi održavanja i sažeci. Operativni popravci nalaze se u evidenciji vozila.",collections:["odrzavanjeVozila","odrzavanjeStanje"]},
  {key:"inventar",label:"Inventar i inventure",description:"Trenutna imovina, brojači, radne i zaključane inventure sa svim revizijama.",collections:["inventar","inventarBrojaci","inventarPostavke","inventarLokacije","inventarOznake","inventarPremjestanja","inventure"]},
  {key:"zaduzenja",label:"Knjiga zaduženja i skladište",description:"Zadužena oprema i stanje skladišta.",collections:["zaduzenja","skladiste"]},
  {key:"posudbe",label:"Posudbe opreme",description:"Aktivne i završene privremene posudbe.",collections:["posudbe"]},
  {key:"kontrolna",label:"Kontrolna knjiga opreme",description:"Kontrole, probni rad i evidencija neispravnosti.",collections:["kontrolnaKnjiga"]},
  {key:"atesti",label:"Atesti opreme",description:"Evidencija atesta i rokovi valjanosti.",collections:["atesti"]},
  {key:"izvjestaji",label:"Izvještaji sjednica",description:"Spremljeni zapisi izvještaja.",collections:["izvjestajiSjednica"]},
  {key:"kalendar",label:"Kalendar aktivnosti",description:"Termini i odazivi članova.",collections:["kalendar","kalendarOdazivi","kalendarStanje"]},
  {key:"najmovi",label:"Najam doma – privatni podaci",description:"Kontakt i financijski podaci rezervacija; za cjelovitu kopiju odaberi i Kalendar.",collections:["najamDoma"]},
  {key:"preglediVozila",label:"Kontrolne liste vozila",description:"Predlošci i povijest pregleda.",collections:["pregledPredlosci","preglediVozila"]},
  {key:"gorivo",label:"Evidencija goriva",description:"Točenja, troškovi i fotografije računa.",collections:["gorivo"]},
  {key:"osobnaOprema",label:"Osobni kartoni opreme",description:"Mjere i povijest održavanja zaštitne opreme.",collections:["osobnaOprema","osobnaOpremaZapisi"]},
  {key:"hidranti",label:"Hidrantska mreža",description:"Lokacije, fotografije i pregledi hidranata.",collections:["hidranti","hidrantPregledi"]},
  {key:"planiranje",label:"Prijedlozi i zadaci",description:"Prijedlozi članova, odluke, nabava, odgovorne osobe i izvršenje zadataka.",collections:["prijedlozi","zadaci"]},
  {key:"oglasnaPloca",label:"Oglasna ploča",description:"Aktivne i arhivirane objave društva.",collections:["oglasnaPloca"]},
  {key:"terminal",label:"Terminal – prisutnost",description:"Evidentirani dolasci i odlasci te trenutno stanje prisutnosti.",collections:["terminalPresence","terminalLog"]},
  {key:"postavke",label:"Postavke društva i dozvole",description:"Postavke DVD-a, članstva korisničkih računa i dnevnik pristupa, bez lozinki.",collections:["members","accountAudit","postavkeIzvjestaja","postavkeDrustva","profileChanges"],org:true},
]);
export const SHEET_NAMES = {
  terminalPresence:"Stanje prisutnosti",terminalLog:"Dolasci i odlasci",oglasnaPloca:"Oglasna ploča",postavkeDrustva:"Postavke društva",postavkeIzvjestaja:"Postavke izvješća",prijedlozi:"Prijedlozi",zadaci:"Zadaci",
  kalendar:"Kalendar",najamDoma:"Najmovi",kalendarOdazivi:"Odazivi",kalendarStanje:"Revizija kalendara",preglediVozila:"Pregledi vozila",pregledPredlosci:"Predlošci pregleda",gorivo:"Gorivo",osobnaOprema:"Osobni kartoni",osobnaOpremaZapisi:"Pregledi zaštitne opreme",hidranti:"Hidranti",hidrantPregledi:"Pregledi hidranata",
  org:"Društvo",clanovi:"Članovi",dogadaji:"Događaji",aktivnostiKategorije:"Kategorije aktivnosti",
  aktivnosti:"Vrste aktivnosti",oprema:"Oprema za događaje",vozila:"Vozila",kilometraza:"Kilometar knjižica",kilometrazaStanje:"Stanje kilometara",odrzavanjeVozila:"Održavanje vozila",odrzavanjeStanje:"Servisni rokovi",inventar:"Inventar",
  inventarBrojaci:"Brojači inventara",inventarPostavke:"Postavke numeriranja",inventarLokacije:"Lokacije opreme",inventarOznake:"Rezervirane oznake",inventarPremjestanja:"Premještanja opreme",inventure:"Inventure",stavke:"Stavke inventura",
  zaduzenja:"Zaduženja",skladiste:"Skladište",posudbe:"Posudbe",kontrolnaKnjiga:"Kontrolna knjiga",
  atesti:"Atesti",izvjestajiSjednica:"Izvještaji sjednica",members:"Korisnici i dozvole",accountAudit:"Dnevnik pristupa",profileChanges:"Promjene profila"
};
export function backupPlan(selected){
  if(!Array.isArray(selected)||selected.some(key=>!BACKUP_GROUPS.some(g=>g.key===key)))throw Error("Nepoznata evidencija.");
  const groups=BACKUP_GROUPS.filter(g=>selected.includes(g.key));
  if(!groups.length)throw Error("Odaberi barem jednu evidenciju.");
  return groups;
}
const tag="$firetrack";
export function encodeValue(value,types={}){
  if(value===null||typeof value==="string"||typeof value==="boolean")return value;
  if(typeof value==="number")return Number.isFinite(value)&&!Object.is(value,-0)?value:{[tag]:"number",value:Object.is(value,-0)?"-0":String(value)};
  if(Array.isArray(value))return value.map(v=>encodeValue(v,types));
  if(types.Timestamp&&value instanceof types.Timestamp)return {[tag]:"timestamp",seconds:value.seconds,nanoseconds:value.nanoseconds};
  if(types.GeoPoint&&value instanceof types.GeoPoint)return {[tag]:"geopoint",latitude:value.latitude,longitude:value.longitude};
  if(types.Bytes&&value instanceof types.Bytes)return {[tag]:"bytes",base64:value.toBase64()};
  if(types.DocumentReference&&value instanceof types.DocumentReference)return {[tag]:"reference",path:value.path};
  if(types.VectorValue&&value instanceof types.VectorValue)return {[tag]:"vector",value:value.toArray().map(v=>encodeValue(v,types))};
  if(value instanceof Date)return {[tag]:"date",value:value.toISOString()};
  if(value&&typeof value==="object"&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null)){
    const map=Object.fromEntries(Object.entries(value).map(([k,v])=>[k,encodeValue(v,types)]));
    return Object.hasOwn(map,tag)?{[tag]:"map",value:map}:map;
  }
  throw Error("Nepodržan tip podatka. Kopija nije izrađena.");
}
const rec=(snap,types)=>({id:snap.id,path:snap.ref.path,data:encodeValue(snap.data(),types)});
const checked=snap=>{
  if(snap.metadata?.fromCache||snap.metadata?.hasPendingWrites)throw Error("Podaci još nisu sinkronizirani. Pokušaj ponovno.");
  return snap;
};
// Inject read-only adapters to allow testing without a live database.
export async function collectBackup({orgId,selected,readOrg,readCollection,types,onProgress=()=>{},assertActive=()=>{},now=()=>new Date()}){
  if(typeof orgId!=="string"||!orgId||orgId.includes("/"))throw Error("Društvo nije dostupno.");
  const groups=backupPlan(selected),base="orgs/"+orgId,startedAt=now().toISOString();
  const collections={},counts={};
  assertActive();
  const org=checked(await readOrg(base));
  if(!org.exists()||org.ref.path!==base)throw Error("Društvo nije dostupno.");
  const name=String(org.data().name||org.data().naziv||orgId);
  for(const [index,group] of groups.entries()){
    assertActive();onProgress({index,total:groups.length,label:group.label});
    let count=0;
    if(group.org){collections.org=[rec(org,types)];count++;}
    for(const key of group.collections){
      const path=base+"/"+key;
      assertActive();
      const snap=checked(await readCollection(path));
      const rows=snap.docs.map(d=>{
        if(d.ref.path!==path+"/"+d.id)throw Error("Neočekivani put dokumenta.");
        return rec(checked(d),types);
      });
      collections[key]=rows;count+=rows.length;
      if(key==="dogadaji"||key==="vozila"){
        const photos=[];
        for(const parent of rows.filter(r=>key==="dogadaji"?r.data.intervencijaFotoCount>0:!!r.data.voziloFotoId)){
          assertActive();
          const childPath=parent.path+"/prilozi/fotografije";
          const snap=checked(await readOrg(childPath));
          if(!snap.exists()||snap.ref.path!==childPath||(key==="dogadaji"?snap.data().images?.length!==parent.data.intervencijaFotoCount:snap.data().images?.length!==1||snap.data().images[0]?.id!==parent.data.voziloFotoId))throw Error("Fotografski prilozi nisu potpuni. Ponovi kopiranje bez istodobnih izmjena.");
          photos.push(rec(snap,types));
        }
        if(photos.length){collections.fotografije=[...(collections.fotografije||[]),...photos];count+=photos.length;}
      }
      if(key==="inventure"){
        const chunks=[];
        for(const parent of rows){
          assertActive();
          const childPath=parent.path+"/stavke";
          const children=checked(await readCollection(childPath)).docs.map(d=>{
            if(d.ref.path!==childPath+"/"+d.id)throw Error("Neočekivani put stavke.");
            return rec(checked(d),types);
          });
          // Include all saved generations, even abandoned drafts, in the JSON.
          const manifest=parent.data;
          if(manifest.generation){
            const active=children.filter(d=>d.data.generation===manifest.generation).sort((a,b)=>a.data.index-b.data.index);
            if(active.length!==manifest.chunkCount||active.some((d,i)=>d.data.index!==i||!Array.isArray(d.data.rows))||
              active.reduce((n,d)=>n+d.data.rows.length,0)!==manifest.rowCount)throw Error("Arhiva inventure nije potpuna. Ponovi kopiranje bez istodobnih izmjena.");
          }
          chunks.push(...children);
        }
        collections.stavke=chunks;count+=chunks.length;
      }
    }
    counts[group.key]=count;
  }
  assertActive();
  onProgress({index:groups.length,total:groups.length,label:"Priprema datoteka"});
  return {format:"firetrack-backup",version:1,orgId,orgName:name,startedAt,finishedAt:now().toISOString(),
    selected:groups.map(g=>g.key),counts,collections,
    scope:"Odabrane Firestore evidencije; bez Firebase Authentication računa, lozinki, globalnog userIndexa i vanjskih privitaka. Čitanja nisu jedna atomska snimka."};
}

const LABELS={
  authorName:"Autor",assigneeName:"Odgovorna osoba",assigneeId:"ID odgovorne osobe",taskId:"Povezani zadatak",proposalId:"Izvorni prijedlog",decisionNote:"Obrazloženje odluke",completion:"Izvršenje",quantity:"Količina",due:"Rok",priority:"Prioritet",
  vehicleId:"ID vozila",vehicleName:"Vozilo",date:"Datum",fromKm:"Početno stanje (km)",toKm:"Završno stanje (km)",distance:"Prijeđeno (km)",driverName:"Vozač",driverId:"ID vozača",eventName:"Događaj",eventId:"ID događaja",type:"Vrsta",description:"Opis / relacija",note:"Napomena",km:"Stanje (km)",provider:"Izvršitelj",costCents:"Trošak (€)",nextKm:"Sljedeći servis (km)",nextDate:"Sljedeći servis (datum)",lastKm:"Zadnje stanje (km)",lastDate:"Zadnji datum",count:"Broj zapisa",
  ime:"Ime",prezime:"Prezime",imeOca:"Ime oca",uloga:"Uloga",datumRodjenja:"Datum rođenja",datumRodenja:"Datum rođenja",
  oib:"OIB",OIB:"OIB",email:"E-mail",telefon:"Telefon",mobitel:"Mobitel",cin:"Čin",specijalnosti:"Specijalnosti",
  lijecnickiDatum:"Datum liječničkog",lijecnicki:"Liječnički vrijedi do",duznosti:"Dužnosti",
  naziv:"Naziv",opis:"Opis",opisRich:"Oblikovani opis (izvor)",vrstaDogadajaVersion:"Verzija razvrstavanja",datum:"Datum",date:"Datum",pocetak:"Početak",kraj:"Završetak",
  clanovi:"Sudionici",vozila:"Vozila",oprema:"Oprema",opremaNazivi:"Nazivi opreme u trenutku događaja",clanSudjelovanje:"Vremena članova",
  clanoviPodmlatka:"Podmladak",minutes:"Minute",kategorija:"Kategorija",kategorijaId:"ID kategorije",aktivnostId:"ID aktivnosti",
  kolicinaVode:"Količina vode (l)",kolicinaPjenila:"Količina pjenila (l)",vrstaPumpe:"Vrsta pumpe",intervencijaPodvrstaId:"ID podvrste intervencije",brojDojavnice:"Broj dojavnice",intervencijaVrsta:"Oznaka intervencije",razlogUlaska:"Razlog ulaska",voziloFotoId:"ID fotografije vozila",intervencijaRucniNaziv:"Dodatni naziv intervencije",intervencijaDetalji:"Sredstva za gašenje i službe",intervencijaFotoCount:"Broj fotografija",intervencijaPodvrstaNaziv:"Podvrsta intervencije",
  vrstaDogadaja:"Skupina događaja",aktivnostKategorijaNaziv:"Kategorija aktivnosti",aktivnostNaziv:"Vrsta aktivnosti",aktivnostKategorijaId:"ID kategorije aktivnosti",voditelj:"Voditelj",vrsta:"Vrsta",tip:"Tip",model:"Model",registracija:"Registracija",oznaka:"Oznaka",
  inv:"Inventarni broj",inventarniBroj:"Inventarni broj",serijski:"Serijski broj",proizvodac:"Proizvođač",
  lokacija:"Lokacija",adresa:"Adresa",podlokacija:"Podlokacija",locationLabel:"Lokacija",kolicina:"Količina",jedinica:"Jedinica mjere",
  voziloId:"ID vozila",godina:"Godina",datumNabave:"Datum nabave",cijena:"Cijena",nacinNabave:"Način nabave",zaduzenaOsoba:"Zadužena osoba",zadnjaInventura:"Zadnja inventura",actual:"Zatečeno stanje",actualCondition:"Zatečena ispravnost",actualNote:"Napomena inventure",inactiveReason:"Razlog neaktivnosti",stanje:"Stanje",napomena:"Napomena",status:"Status",commission:"Komisija",note:"Napomena",
  revision:"Revizija",previousQty:"Prethodna količina",actualQty:"Zatečena količina",rowCount:"Broj stavki",
  createdAt:"Kreirano",updatedAt:"Zadnja izmjena",lockedAt:"Zaključano",createdBy:"Kreirao (UID)",updatedBy:"Izmijenio (UID)",
  active:"Aktivan",role:"Uloga računa",fullName:"Ime i prezime",permissions:"Dozvole",clanId:"ID člana",eventId:"ID događaja",
  operativniKvarovi:"Kvarovi",operativniIzlasci:"Izlasci vozila",izlazak:"Izlazak",povratak:"Povratak",
  datumPovrata:"Datum povrata",vrijediDo:"Vrijedi do",posudeno:"Posuđeno",vraceno:"Vraćeno",
  sequence:"Zadnji broj",generation:"Generacija",parentId:"ID nadređenog zapisa",chunkId:"ID dijela",activeGeneration:"Važeća generacija",
  eventName:"Događaj",memberName:"Član",memberId:"ID člana",id:"ID stavke",name:"Naziv",
};
const PRIORITY=["ime","prezime","uloga","datumRodjenja","datumRodenja","oib","OIB","lijecnickiDatum","lijecnicki","cin","telefon","email","naziv","eventName","memberName","datum","date","pocetak","kraj","minutes","inv","inventarniBroj","kategorija","model","registracija","locationLabel","lokacija","kolicina","stanje","status"];
const localDate=new Intl.DateTimeFormat("hr-HR",{timeZone:"Europe/Zagreb",dateStyle:"short",timeStyle:"medium"});
function readable(v){
  if(v===null||v===undefined)return "";
  if(typeof v==="boolean")return v?"Da":"Ne";
  if(typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(v)&&Number.isFinite(Date.parse(v)))return localDate.format(new Date(v));
  if(typeof v!=="object")return v;
  if(Array.isArray(v))return v.map(x=>typeof x==="object"&&x!==null?JSON.stringify(x):String(readable(x))).join("\n");
  if(v[tag]==="timestamp")return localDate.format(new Date(v.seconds*1000+v.nanoseconds/1e6));
  if(v[tag]==="reference")return v.path;
  if(v[tag]==="date"||v[tag]==="number")return v.value;
  return JSON.stringify(v);
}
export function backupSheets(backup){
  const c=backup.collections,sheets=[];
  const selected=backupPlan(backup.selected);
  sheets.push({name:"Sadržaj",headers:["Podatak","Vrijednost"],rows:[
    ["Društvo",backup.orgName],["ID društva",backup.orgId],
    ["Početak izrade (UTC)",backup.startedAt],["Završetak čitanja (UTC)",backup.finishedAt],
    ["Napomena",backup.scope],["Statistika i podmladak","Izračunavaju se iz članova i događaja; podaci su u pripadajućim listovima."],
    ["Napomena za Excel","Datumi vremena iz baze prikazani su u zoni Europe/Zagreb; duge ćelije mogu biti skraćene. JSON čuva originalne podatke."],
    ...selected.map(g=>[g.label,backup.counts[g.key]+" dokumenata"])
  ]});
  const names=(items,fn)=>new Map((items||[]).map(r=>[r.id,fn(r.data)]));
  const people=names(c.clanovi,d=>[d.ime,d.prezime].filter(Boolean).join(" "));
  const vehicles=names(c.vozila,d=>[d.oznaka,d.model,d.registracija].filter(Boolean).join(" "));
  const equipment=names(c.oprema,d=>d.naziv);
  (c.inventar||[]).forEach(r=>equipment.set(eventInventoryId(r.id),r.data.naziv+(r.data.inv?" ("+r.data.inv+")":"")));
  const fields=(name,records)=>{
    const rows=records.map(r=>r.data);
    const keys=[...new Set(rows.flatMap(d=>Object.keys(d)))].sort((a,b)=>{
      const order=k=>PRIORITY.includes(k)?PRIORITY.indexOf(k):PRIORITY.length;
      return order(a)-order(b)||a.localeCompare(b,"hr");
    });
    const used=new Set(["ID dokumenta","Put dokumenta"]);
    const headers=keys.map(key=>{const label=LABELS[key]||key;const chosen=used.has(label)?label+" ("+key+")":label;used.add(chosen);return chosen;});
    sheets.push({name,headers:["ID dokumenta",...headers,"Put dokumenta"],rows:records.map(r=>[r.id,...keys.map(k=>k==="costCents"&&typeof r.data[k]==="number"?r.data[k]/100:readable(r.data[k])),r.path])});
  };
  for(const [key,records] of Object.entries(c)){
    if(key==="postavkeIzvjestaja"){
      fields("Postavke izvješća",records.map(r=>({...r,data:{...r.data,logo:r.data.logo?.name||"Bez logotipa"}})));
      continue;
    }
    if(key==="fotografije"){
      fields("Fotografije (u JSON kopiji)",records.flatMap(r=>(r.data.images||[]).map(p=>({id:p.id,path:r.path,data:{parentId:r.path.split("/")[3],evidencija:r.path.split("/")[2]==="vozila"?"Vozila":"Događaji",naziv:p.name,width:p.width,height:p.height}}))));
      continue;
    }
    if(key==="stavke"){
      const parents=new Map((c.inventure||[]).map(r=>[r.id,r.data]));
      const flattened=records.flatMap(r=>{
        const parentId=r.path.split("/")[3];
        return (Array.isArray(r.data.rows)?r.data.rows:[]).map((data,index)=>({id:r.id+":"+(index+1),path:r.path,
          data:{...data,parentId,chunkId:r.id,generation:r.data.generation,activeGeneration:parents.get(parentId)?.generation===r.data.generation}}));
      });
      fields(SHEET_NAMES[key],flattened);
      continue;
    }
    const display=records.filter(r=>!(key==="skladiste"&&r.id==="__firetrack_book_revision")&&!(key==="aktivnostiKategorije"&&r.id===INTERVENTION_CATALOG_ID)).map(r=>{
      if(key==="clanovi")return {...r,data:{...r.data,uloga:displayMemberRole(r.data.uloga)}};
      if(key!=="dogadaji")return r;
      const resolve=(v,map)=>Array.isArray(v)?v.map(id=>map.get(id)||id):v;
      return {...r,data:{...r.data,vrstaDogadaja:eventGroupLabel(eventGroup(r.data,(c.aktivnostiKategorije||[]).map(x=>({...x.data,id:x.id})),(c.aktivnosti||[]).map(x=>({...x.data,id:x.id})))),...(r.data.intervencijaVrsta?{intervencijaVrsta:({real:"Prava",internal:"Interna"}[r.data.intervencijaVrsta]||r.data.intervencijaVrsta)}:{}),clanovi:resolve(r.data.clanovi,people),vozila:resolve(r.data.vozila,vehicles),oprema:Array.isArray(r.data.oprema)?r.data.oprema.map(id=>eventEquipmentName(r.data,id,equipment.get(id))||id):r.data.oprema}};
    });
    fields(SHEET_NAMES[key]||key,display);
    if(key==="aktivnostiKategorije"){
      const saved=records.find(r=>r.id===INTERVENTION_CATALOG_ID);
      const catalog=interventionCatalogState(saved?.data);
      const rows=[];
      if(!catalog.error){
        function add(parentId="",ancestors=[]){
          for(const node of interventionChildren(catalog.nodes,parentId)){
            const path=[...ancestors,node.naziv];
            rows.push([node.id,...[0,1,2].map(i=>path[i]||""),saved?"Prilagođeno DVD-u":"Zadani katalog"]);
            add(node.id,path);
          }
        }
        add();
      }else rows.push(["","","","",catalog.error+" – izvorni zapis u JSON kopiji"]);
      sheets.push({name:"Vrste intervencija",headers:["ID stavke","Skupina","Vrsta","Podvrsta","Izvor"],rows});
    }
    if(key==="dogadaji"){
      const attendance=records.flatMap(event=>{
        const r=event.data,details=Array.isArray(r.clanSudjelovanje)?r.clanSudjelovanje:[];
        const ids=[...new Set([...(Array.isArray(r.clanovi)?r.clanovi:[]),...details.map(x=>x?.id).filter(Boolean)])];
        return ids.flatMap(id=>{
          const matches=details.filter(x=>x?.id===id);
          return (matches.length?matches:[{}]).map((a,i)=>({id:event.id+":"+id+":"+i,path:event.path,
            data:{eventId:event.id,eventName:r.naziv||"",datum:r.datum||r.pocetak||"",memberId:id,memberName:people.get(id)||"",...a}}));
        });
      });
      fields("Sudjelovanje članova",attendance);
    }
    // Individual vehicle trips/faults and equipment faults are easier to inspect separately.
    for(const [field,label] of [["operativniIzlasci","Izlasci vozila"],["operativniKvarovi",key==="vozila"?"Kvarovi vozila":key==="inventar"?"Kvarovi inventara":key==="kontrolnaKnjiga"?"Kvarovi kontrolne knjige":"Kvarovi skladišta"],["unosi","Zapisi kontrolne knjige"],["servisi","Servisi vozila"]]){
      const nested=records.flatMap(r=>(Array.isArray(r.data[field])?r.data[field]:[]).map((entry,i)=>({
        id:r.id+":"+i,path:r.path,data:{parentId:r.id,naziv:r.data.naziv||r.data.model||r.data.oznaka||"",...entry}
      })));
      if(nested.length)fields(label,nested);
    }
  }
  return sheets;
}
export function backupFilename(backup,ext){
  const name=backup.orgName.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9_-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,70)||"DVD";
  // Use local calendar date in the filename; append UTC time for unique names.
  const day=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Zagreb",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(backup.finishedAt));
  return "FireTrack-"+name+"-"+day+"-"+backup.finishedAt.slice(11,19).replace(/:/g,"")+"Z."+ext;
}
