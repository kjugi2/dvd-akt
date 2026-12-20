import {collection,getDocsFromServer} from "firebase/firestore";
import {db} from "../lib/firebase";
import {useActiveOrg} from "../hooks/useActiveOrg";
import {Notice} from "./InsightUI";
import "../pages/Evidencije.css";
import "../pages/CatalogUI.css";

export function CatalogPage({Page}){
  const {orgId,loading,error}=useActiveOrg();
  return <div className="ft-insights ft-books ft-catalog">{loading?<Notice>Učitavanje društva…</Notice>:error?<Notice error>{String(error)}</Notice>:orgId?<Page key={orgId} orgId={orgId}/>:<Notice>Odaberi DVD za nastavak.</Notice>}</div>;
}
export async function freshRows(orgId,name){
  const snap=await getDocsFromServer(collection(db,"orgs",orgId,name));
  return snap.docs.map(d=>({...d.data(),id:d.id}));
}
export function RowActions({edit,remove,disabled,protectedItem,canEdit=true,canDelete=true}){
  return <div className="fi-actions cat-row-actions">{canEdit&&<button type="button" className="fi-quiet" onClick={edit} disabled={disabled}>Uredi</button>}{canDelete&&<button type="button" className="fi-danger" onClick={remove} disabled={disabled||protectedItem} title={protectedItem?"Stavka se koristi u događajima i ne može se obrisati.":undefined}>Obriši</button>}</div>;
}
export function LoadState({ready,error}){return error?<Notice error>{error} Osvježi stranicu za ponovni pokušaj.</Notice>:!ready?<Notice>Učitavanje podataka iz baze…</Notice>:null;}
