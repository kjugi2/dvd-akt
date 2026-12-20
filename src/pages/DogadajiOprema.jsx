import useActiveOrg from "../hooks/useActiveOrg";
import {mayEdit,mayDelete} from "./permissionsUtils";
import {useState} from "react";
import {OpremaAPI} from "../services/db";
import useBookData from "../hooks/useBookData";
import {InsightHeader,Metric,Panel,Notice,Table,Tone} from "../components/InsightUI";
import {BookModal,Field} from "../components/BookUI";
import {CatalogPage,RowActions,LoadState,freshRows} from "../components/CatalogUI";
import {catalogKey,cleanName,matches,nameSort,references} from "./catalogUtils";

export default function DogadajiOprema(){return <CatalogPage Page={Equipment}/>;}
function Equipment({orgId}){
  const session=useActiveOrg(),canEdit=mayEdit(session,"oprema"),canDelete=mayDelete(session,"oprema");
  const {data,ready,error}=useBookData(orgId,["oprema","dogadaji"]);
  const [query,setQuery]=useState(""),[filter,setFilter]=useState(""),[modal,setModal]=useState(null),[name,setName]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[formError,setFormError]=useState("");
  const refs=references(data.dogadaji).equipment;
  const rows=data.oprema.slice().sort(nameSort).map(a=>({...a,usage:refs.get(a.id)||0}));
  const used=rows.filter(a=>a.usage>0).length;
  const visible=rows.filter(a=>matches(query,a.naziv)&&(!filter||(filter==="used"?a.usage>0:a.usage===0)));
  const open=(row={})=>{setName(row.naziv||"");setFormError("");setMessage("");setModal(row);};
  async function save(e){
    e.preventDefault();if(busy||!ready||!modal)return;
    const value=cleanName(name);if(!value)return;
    setBusy(true);setFormError("");
    try{
      const latest=await freshRows(orgId,"oprema");
      if(latest.some(a=>a.id!==modal.id&&catalogKey(a.naziv)===catalogKey(value)))throw new Error("Oprema s tim nazivom već postoji.");
      if(modal.id)await OpremaAPI.updateName(orgId,modal.id,value);else await OpremaAPI.createIfNotExists(orgId,value);
      setModal(null);
    }catch(e){setFormError(e.message||"Spremanje nije uspjelo.");}finally{setBusy(false);}
  }
  async function remove(row){if(!canDelete)return;
    if(busy||!ready)return;setBusy(true);setMessage("");
    try{
      if(references(await freshRows(orgId,"dogadaji")).equipment.has(row.id))throw new Error("Oprema je povezana s događajem. Brisanje nije dopušteno.");
      if(window.confirm('Obrisati opremu „'+row.naziv+'”?'))await OpremaAPI.remove(orgId,row.id);
    }catch(e){setMessage(e.message||"Brisanje nije uspjelo.");}finally{setBusy(false);}
  }
  return <><InsightHeader title="Događaji – oprema" subtitle="Katalog opreme koja se odabire prilikom unosa događaja."><button className="fi-primary" disabled={!canEdit||!ready||busy} onClick={()=>open()}>+ Dodaj opremu</button></InsightHeader>
  <LoadState ready={ready} error={error}/>{message&&<Notice error>{message}</Notice>}
  <div className="fi-metrics cat-three"><Metric label="Ukupno opreme" value={ready?rows.length:"—"}/><Metric label="Korišteno u događajima" value={ready?used:"—"} tone="green"/><Metric label="Još nije korišteno" value={ready?rows.length-used:"—"} tone="blue"/></div>
  <Panel title="Popis opreme" subtitle={ready?visible.length+" od "+rows.length+" stavki":undefined}>
    <div className="bk-filters"><Field label="Pretraži"><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Naziv opreme…"/></Field><Field label="Uporaba"><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Sva oprema</option><option value="used">Korištena</option><option value="unused">Nekorištena</option></select></Field><button className="fi-quiet" onClick={()=>{setQuery("");setFilter("");}}>Očisti filtre</button></div>
    {ready&&<Table rows={visible} columns={[{key:"naziv",label:"Naziv opreme",render:a=><strong>{a.naziv||"—"}</strong>},{key:"usage",label:"Broj događaja"},{key:"status",label:"Uporaba",render:a=><Tone code={a.usage?"green":"neutral"}>{a.usage?"U evidenciji":"Nekorišteno"}</Tone>},{key:"actions",label:"Akcije",render:a=><RowActions canEdit={canEdit} canDelete={canDelete} edit={()=>open(a)} remove={()=>remove(a)} disabled={busy} protectedItem={!!a.usage}/>}]} empty="Nema opreme koja odgovara odabranim filtrima."/>}
  </Panel>
  {modal&&<BookModal title={modal.id?"Uredi opremu":"Dodaj opremu"} description="Naziv će biti dostupan pri unosu događaja." close={()=>setModal(null)} submit={save} busy={busy} error={formError} disableSave={!cleanName(name)||!ready}><Field label="Naziv opreme" required><input required value={name} onChange={e=>setName(e.target.value)} placeholder="Npr. motorna pila"/></Field></BookModal>}</>;
}
