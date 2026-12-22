export const isOrgActive = org => (org.status ?? "active") === "active";
export const isUserActive = user => user.active === true;
export const roleLabel = role => role === "admin" ? "Administrator" : role === "member" ? "Član" : "Nepoznata uloga";
const normalize = value => String(value ?? "").trim().toLocaleLowerCase("hr-HR");
export function filterRecords(records, search = "", status = "all", kind = "org") {
  const active = kind === "org" ? isOrgActive : isUserActive;
  const needle = normalize(search);
  return records.filter(record =>
    (status === "all" || (status === "active" ? active(record) : !active(record))) &&
    (kind === "org" ? [record.name, record.id] : [record.fullName, record.email, roleLabel(record.role)])
      .some(value => normalize(value).includes(needle))
  );
}
export function recordCounts(records, kind = "org") {
  const active = records.filter(kind === "org" ? isOrgActive : isUserActive).length;
  return { total: records.length, active, inactive: records.length - active };
}

export const DELETE_CONFIRMATION="OBRIŠI";
export function mergeDeletionJobs(orgs,jobs){
  const pending=new Map(jobs.filter(j=>["running","failed"].includes(j.state)).map(j=>[j.id,j]));
  const rows=orgs.map(o=>pending.has(o.id)?{...o,status:"deleting",deletionJob:pending.get(o.id)}:o);
  for(const [id,job] of pending)if(!rows.some(o=>o.id===id))rows.push({id,name:job.orgName,status:"deleting",deletionJob:job});
  return rows;
}
export function canStartDeletion(org,now=Date.now()){
  return org.status==="inactive"||org.status==="deleting"&&!!org.deletionJob&&(org.deletionJob.state==="failed"||org.deletionJob.state==="running"&&Number(org.deletionJob.leaseUntil)<=now);
}
