import {useState} from "react";
import {v4 as uuid} from "uuid";
import {db} from "../lib/firebase";
import {Panel,Notice,Empty} from "./InsightUI";
import {BookModal,Field} from "./BookUI";
import {RowActions} from "./CatalogUI";
import {interventionChildren,interventionDepth,interventionSubtree} from "../pages/interventionCatalog";
import {changeInterventionCatalog} from "../services/interventionCatalog";
import {catalogKey,cleanName} from "../pages/catalogUtils";

const levelNames=["skupinu","vrstu","podvrstu"];
export default function InterventionCatalog({orgId,catalog,ready,canEdit,canDelete,query=""}){
  const [expanded,setExpanded]=useState({}),[modal,setModal]=useState(null),[name,setName]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[formError,setFormError]=useState("");
  const {nodes,version}=catalog;
  const roots=interventionChildren(nodes);
  const matches=id=>!query||interventionSubtree(nodes,id).some(key=>catalogKey(nodes[key].naziv).includes(catalogKey(query)));
  const open=(kind,node=null,parentId="")=>{
    setModal({kind,node,parentId,version});
    setName(node?.naziv||"");setFormError("");setError("");
  };
  async function save(e){
    e.preventDefault();if(!canEdit||busy||!modal||!ready||catalog.error)return;
    const value=cleanName(name);
    if(!value)return;
    setBusy(true);setFormError("");
    try{
      const change=modal.kind==="rename"?{kind:"rename",id:modal.node.id,naziv:value}:{kind:"add",parentId:modal.parentId,id:"int_"+uuid(),naziv:value};
      await changeInterventionCatalog(db,orgId,modal.version,change);
      if(modal.parentId)setExpanded(x=>({...x,[modal.parentId]:true}));
      setModal(null);
    }catch(e){setFormError(e.message||"Spremanje nije uspjelo.");}
    finally{setBusy(false);}
  }
  async function remove(node){
    if(!canDelete||busy||!ready||catalog.error)return;
    const count=interventionSubtree(nodes,node.id).length;
    if(!window.confirm('Ukloniti „'+node.naziv+'”'+(count>1?' i '+(count-1)+' pripadajućih stavki':'')+' iz odabira? Prijašnji događaji zadržavaju svoje podatke.'))return;
    setBusy(true);setError("");
    try{await changeInterventionCatalog(db,orgId,version,{kind:"delete",id:node.id});}
    catch(e){setError(e.message||"Brisanje nije uspjelo.");}
    finally{setBusy(false);}
  }
  function row(node,depth,ancestorMatches=false){
    const children=interventionChildren(nodes,node.id),ownMatches=ancestorMatches||!!query&&catalogKey(node.naziv).includes(catalogKey(query));
    if(!ownMatches&&!matches(node.id))return null;
    const isOpen=!!expanded[node.id]||!!query;
    return <div key={node.id} className={"int-catalog-node int-depth-"+depth}>
      <div className="int-catalog-row">
        {children.length?<button type="button" className="cat-group-toggle" aria-expanded={isOpen} disabled={!!query} onClick={()=>setExpanded(x=>({...x,[node.id]:!x[node.id]}))}><span className="cat-chevron">{isOpen?"▾":"▸"}</span><span><strong>{node.naziv}</strong><small>{children.length} {depth===1?"vrsta":"podvrsta"}</small></span></button>:<span className="int-catalog-label">{node.naziv}</span>}
        <div className="int-catalog-actions">
          {depth<3&&canEdit&&<button type="button" className="fi-quiet" disabled={busy||!ready} onClick={()=>open("add",null,node.id)}>+ {depth===1?"Vrsta":"Podvrsta"}</button>}
          <RowActions canEdit={canEdit} canDelete={canDelete} disabled={busy||!ready} edit={()=>open("rename",node,node.parentId)} remove={()=>remove(node)}/>
        </div>
      </div>
      {isOpen&&children.length>0&&<div className="int-catalog-children">{children.map(c=>row(c,depth+1,ownMatches))}</div>}
    </div>;
  }
  const depth=modal?modal.node?interventionDepth(nodes,modal.node.id):1+interventionDepth(nodes,modal.parentId):1;
  return <Panel title="Intervencije" subtitle="Skupina → vrsta → podvrsta" action={<div className="fi-actions">
    {canEdit&&<button type="button" className="fi-primary" disabled={busy||!ready||!!catalog.error} onClick={()=>open("add")}>+ Skupina</button>}
    <button type="button" className="fi-quiet" disabled={!ready||!!catalog.error} onClick={()=>setExpanded(Object.fromEntries(Object.keys(nodes).map(id=>[id,true])))}>Proširi sve</button>
    <button type="button" className="fi-quiet" onClick={()=>setExpanded({})}>Sažmi</button>
  </div>}>
    {catalog.error?<Notice error>{catalog.error} Katalog nije mijenjan.</Notice>:!ready?<Empty>Učitavanje kataloga…</Empty>:!roots.some(r=>matches(r.id))?<Empty>{query?"Nema odgovarajućih intervencija.":"Nema skupina. Dodaj novu skupinu."}</Empty>:<div className="int-catalog-tree">{roots.map(r=>row(r,1))}</div>}
    {error&&<Notice error>{error}</Notice>}
    {modal&&<BookModal title={(modal.kind==="rename"?"Uredi ":"Dodaj ")+(levelNames[depth-1]||"stavku")} description={modal.parentId?nodes[modal.parentId]?.naziv||"":"Katalog intervencija"} close={()=>{if(!busy)setModal(null);}} submit={save} busy={busy} error={formError} disableSave={!cleanName(name)||!ready||!!catalog.error}>
      <Field label="Naziv" required><input required maxLength={140} value={name} onChange={e=>setName(e.target.value)}/></Field>
      {modal.kind==="rename"&&<p className="cat-help">Naziv se mijenja za nove odabire; stari događaji zadržavaju upisani naziv.</p>}
    </BookModal>}
  </Panel>;
}
