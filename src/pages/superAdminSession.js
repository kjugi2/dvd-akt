import {orgType} from "./orgMode.js";
export const isWorkspaceActive=org=>!!org&&(org.status??"active")==="active";
// Base account is still SuperAdmin. The effective DVD view uses administrator permissions.
export function scopedSuperSession(base,requestedOrgId,scope){
  if(base.role!=="superadmin"||!requestedOrgId)return base;
  const current=scope?.orgId===requestedOrgId&&scope?.uid===base.user?.uid?scope:null;
  const allowed=!!current?.ready&&isWorkspaceActive(current.org);
  return {...base,isSuperAdmin:true,role:allowed?"admin":"superadmin",orgId:allowed?requestedOrgId:null,orgName:allowed?(current.org.name||requestedOrgId):null,
    orgType:allowed?orgType(current.org.orgType):"standard",loading:!current?.ready,active:allowed,error:current?.ready&&!allowed?(current.error||"Društvo ne postoji ili nije aktivno."):null,requestedOrgId};
}
