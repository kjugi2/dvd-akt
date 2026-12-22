import useActiveOrg from "../hooks/useActiveOrg";
import {mayEdit,mayDelete} from "./permissionsUtils";
import {useState} from "react";
import {collection,doc,serverTimestamp,writeBatch} from "firebase/firestore";
import {db} from "../lib/firebase";
import {AktivnostiAPI,AktivnostiKategorijeAPI} from "../services/db";
import useBookData from "../hooks/useBookData";
import {InsightHeader,Metric,Panel,Notice,Empty,Table,Tone} from "../components/InsightUI";
import {BookModal,Field} from "../components/BookUI";
import {CatalogPage,RowActions,LoadState,freshRows} from "../components/CatalogUI";
import {EVENT_GROUPS,categoryGroup,withHouseEntryCategory,isHouseEntryCategory} from "./dogadajiUtils";
import {activityGroups,catalogKey,cleanName,matches,references,uniqueNames} from "./catalogUtils";
import InterventionCatalog from "../components/InterventionCatalog";
import {INTERVENTION_CATALOG_ID,interventionCatalogState,regularCategories} from "./interventionCatalog";

export default function DogadajiPopisAktivnosti(){return <CatalogPage Page={Activities}/>;}
function Activities({orgId}){
  const session=useActiveOrg(),canEdit=mayEdit(session,"aktivnosti"),canDelete=mayDelete(session,"aktivnosti");
  const {data,ready,error}=useBookData(orgId,["aktivnostiKategorije","aktivnosti","dogadaji"]);
  const [query,setQuery]=useState(""),[expanded,setExpanded]=useState({}),[modal,setModal]=useState(null),[name,setName]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[formError,setFormError]=useState("");
  const [group,setGroup]=useState("activity");
  const refs=references(data.dogadaji);
  const categories=withHouseEntryCategory(regularCategories(data.aktivnostiKategorije));
  const interventionCatalog=interventionCatalogState(data.aktivnostiKategorije.find(r=>r.id===INTERVENTION_CATALOG_ID));
  const groups=activityGroups(categories,data.aktivnosti).filter(g=>categoryGroup(g)!=="intervention");
  const visible=groups.map(g=>({...g,allItems:g.items,items:matches(query,g.naziv)?g.items:g.items.filter(a=>matches(query,a.naziv))})).filter(g=>matches(query,g.naziv)||g.items.length);
  const open=(kind,row=null,catId=null,initialGroup="activity")=>{setModal({kind,row,catId});setName(row?.naziv||"");setGroup(row&&kind==="category"?categoryGroup(row):initialGroup);setFormError("");setMessage("");};
  async function save(e){
    e.preventDefault();if(busy||!ready||!modal)return;
    const {kind,row,catId}=modal,value=cleanName(name);
    if(!value)return;setBusy(true);setFormError("");
    try{
      if(kind==="category"){
        const latest=withHouseEntryCategory(regularCategories(await freshRows(orgId,"aktivnostiKategorije")));
        if(isHouseEntryCategory({naziv:value})||latest.some(a=>a.id!==row?.id&&catalogKey(a.naziv)===catalogKey(value)))throw new Error("Kategorija s tim nazivom već postoji.");
        const payload={naziv:value,naziv_ci:catalogKey(value),vrstaDogadaja:group};
        if(row)await AktivnostiKategorijeAPI.update(orgId,row.id,payload);else await AktivnostiKategorijeAPI.create(orgId,payload);
      }else{
        const latest=await freshRows(orgId,"aktivnosti");
        const category=row?row.kategorijaId:catId;
        const existing=latest.filter(a=>a.kategorijaId===category&&a.id!==row?.id);
        if(row){
          if(existing.some(a=>catalogKey(a.naziv)===catalogKey(value)))throw new Error("Aktivnost s tim nazivom već postoji u kategoriji.");
          await AktivnostiAPI.update(orgId,row.id,{naziv:value,naziv_ci:catalogKey(value)});
        }else{
          if(!regularCategories(await freshRows(orgId,"aktivnostiKategorije")).some(c=>c.id===catId))throw new Error("Kategorija više nije dostupna.");
          const names=uniqueNames(name).filter(n=>!existing.some(a=>catalogKey(a.naziv)===catalogKey(n)));
          if(!names.length)throw new Error("Sve unesene aktivnosti već postoje.");
          if(names.length>400)throw new Error("Dodaj najviše 400 aktivnosti odjednom.");
          const batch=writeBatch(db);
          for(const naziv of names)batch.set(doc(collection(db,"orgs",orgId,"aktivnosti")),{naziv,naziv_ci:catalogKey(naziv),kategorijaId:catId,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
          await batch.commit();
          setExpanded(x=>({...x,[catId]:true}));
        }
      }
      setModal(null);
    }catch(e){setFormError(e.message||"Spremanje nije uspjelo.");}finally{setBusy(false);}
  }
  async function remove(row,category=false){if(!canDelete)return;
    if(busy||!ready)return;setBusy(true);setMessage("");
    try{
      const latest=references(await freshRows(orgId,"dogadaji"));
      if(category){
        const children=(await freshRows(orgId,"aktivnosti")).filter(a=>a.kategorijaId===row.id);
        if(latest.categories.has(row.id)||children.some(a=>latest.activities.has(a.id)))throw new Error("Kategorija ili njezine aktivnosti koriste se u događajima.");
        if(children.length>400)throw new Error("Prvo ukloni nekorištene aktivnosti pojedinačno.");
        if(!window.confirm('Obrisati kategoriju „'+row.naziv+'” i '+children.length+' pripadajućih aktivnosti?'))return;
        const batch=writeBatch(db);
        children.forEach(a=>batch.delete(doc(db,"orgs",orgId,"aktivnosti",a.id)));
        batch.delete(doc(db,"orgs",orgId,"aktivnostiKategorije",row.id));
        await batch.commit();
      }else{
        if(latest.activities.has(row.id))throw new Error("Aktivnost se koristi u događajima i ne može se obrisati.");
        if(window.confirm('Obrisati aktivnost „'+row.naziv+'”?'))await AktivnostiAPI.remove(orgId,row.id);
      }
    }catch(e){setMessage(e.message||"Brisanje nije uspjelo.");}finally{setBusy(false);}
  }
  const metrics=[["Kategorije aktivnosti",groups.filter(g=>g.id).length],["Vrste aktivnosti",groups.reduce((n,g)=>n+g.items.length,0)],["Stavke intervencija",interventionCatalog.error?"—":Object.keys(interventionCatalog.nodes).length,"green"]];
  return <><InsightHeader title="Događaji – popis aktivnosti" subtitle="Upravljanje kategorijama i vrstama aktivnosti dostupnima pri unosu događaja."><button className="fi-primary" disabled={!canEdit||!ready||busy} onClick={()=>open("category")}>+ Dodaj kategoriju</button></InsightHeader>
  <LoadState ready={ready} error={error}/>{message&&<Notice error>{message}</Notice>}
  <div className="fi-metrics cat-three">{metrics.map(([label,value,tone])=><Metric key={label} label={label} value={ready?value:"—"} tone={tone}/>)}</div>
  <Panel title="Kategorije i aktivnosti" subtitle={ready?visible.length+" grupa u prikazu":undefined}><div className="bk-filters"><Field label="Pretraži kategorije i aktivnosti"><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Npr. intervencija, vježba…"/></Field><button className="fi-quiet" onClick={()=>setExpanded(Object.fromEntries(groups.map(g=>[g.id,true])))}>Proširi sve</button><button className="fi-quiet" onClick={()=>{setExpanded({});setQuery("");}}>Sažmi sve</button></div></Panel>
  <InterventionCatalog orgId={orgId} catalog={interventionCatalog} ready={ready} canEdit={canEdit} canDelete={canDelete} query={query}/>
  {ready&&!visible.length&&<Panel title="Ostale aktivnosti"><Empty>Nema kategorija ili aktivnosti za prikaz.</Empty></Panel>}
  {ready&&EVENT_GROUPS.filter(([key])=>key!=="intervention").map(([key,label])=><div key={key} className="cat-kind-section"><div className="cat-kind-heading"><div><h3>{label==="Ostala aktivnost"?"Ostale aktivnosti":label}</h3><span>{groups.filter(g=>categoryGroup(g)===key).length} kategorija</span></div>{key!=="intervention"&&<button type="button" className="fi-quiet" disabled={!canEdit||busy} onClick={()=>open("category",null,null,key)}>+ Kategorija</button>}</div>{visible.filter(g=>categoryGroup(g)===key).map(g=>{
    if(isHouseEntryCategory(g))return <section className="fi-panel cat-group" key={g.id}><div className="cat-group-head"><div><strong>{g.naziv}</strong><p className="cat-help">Razlog ulaska upisuje se slobodno pri dodavanju događaja.</p></div><Tone code="neutral">Ručni unos</Tone></div></section>;
    const isOpen=expanded[g.id]||!!query;
    const protectedGroup=refs.categories.has(g.id)||g.allItems.some(a=>refs.activities.has(a.id));
    return <section className="fi-panel cat-group" key={g.id??"uncategorized"}><div className="cat-group-head"><button className="cat-group-toggle" type="button" aria-expanded={isOpen} disabled={!!query} onClick={()=>setExpanded(x=>({...x,[g.id]:!x[g.id]}))}><span className="cat-chevron">{isOpen?"▾":"▸"}</span><span><strong>{g.naziv}</strong><small>{g.allItems.length} aktivnosti</small></span></button>{g.id&&<div className="fi-actions"><button className="fi-primary" disabled={!canEdit||busy} onClick={()=>open("activity",null,g.id)}>+ Aktivnost</button><RowActions canEdit={canEdit} canDelete={canDelete} edit={()=>open("category",g)} remove={()=>remove(g,true)} disabled={busy} protectedItem={protectedGroup}/></div>}</div>
    {isOpen&&<Table rows={g.items} columns={[{key:"naziv",label:"Vrsta aktivnosti",render:a=><strong>{a.naziv||"—"}</strong>},{key:"usage",label:"Broj događaja",render:a=>refs.activities.get(a.id)||0},{key:"status",label:"Uporaba",render:a=><Tone code={refs.activities.has(a.id)?"green":"neutral"}>{refs.activities.has(a.id)?"U evidenciji":"Nekorišteno"}</Tone>},{key:"actions",label:"Akcije",render:a=><RowActions canEdit={canEdit} canDelete={canDelete} edit={()=>open("activity",a,g.id)} remove={()=>remove(a)} disabled={busy} protectedItem={refs.activities.has(a.id)}/>}]} empty="U ovoj kategoriji još nema aktivnosti."/>}</section>;
  })}{!visible.some(g=>categoryGroup(g)===key)&&<div className="cat-kind-empty">Nema kategorija u ovoj skupini.</div>}</div>)}
  {modal&&<BookModal title={modal.kind==="category"?(modal.row?"Uredi kategoriju":"Dodaj kategoriju"):(modal.row?"Uredi aktivnost":"Dodaj aktivnosti")} close={()=>setModal(null)} submit={save} busy={busy} error={formError} disableSave={!cleanName(name)||!ready}>{modal.kind==="category"&&<Field label="Skupina događaja" required><select value={group} onChange={e=>setGroup(e.target.value)}>{EVENT_GROUPS.filter(([key])=>key!=="intervention").map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></Field>}{modal.kind==="activity"&&!modal.row?<><Field label="Nazivi aktivnosti (jedna po retku)" required><textarea required rows={7} value={name} onChange={e=>setName(e.target.value)} placeholder={"Intervencija\nVježba\nOsposobljavanje"}/></Field><p className="cat-help">{uniqueNames(name).length} različitih naziva; postojeći nazivi bit će preskočeni.</p></>:<Field label={modal.kind==="category"?"Naziv kategorije":"Naziv aktivnosti"} required><input required value={name} onChange={e=>setName(e.target.value)}/></Field>}</BookModal>}</>;
}
