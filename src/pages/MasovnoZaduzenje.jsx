import {Navigate} from "react-router-dom";
import useActiveOrg from "../hooks/useActiveOrg";
// Masovno zaduživanje je sada dio jedinstvenog obrasca Knjige zaduženja.
export default function MasovnoZaduzenje(){
  const {orgId,loading}=useActiveOrg();
  if(loading||!orgId)return <p>Učitavanje DVD-a…</p>;
  return <Navigate to={`/app/${orgId}/knjiga-zaduzenja`} replace/>;
}
