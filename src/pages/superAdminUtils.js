export const isOrgActive = org => (org.status ?? "active") !== "inactive";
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
