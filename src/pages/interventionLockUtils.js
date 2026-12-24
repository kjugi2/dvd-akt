import {mayView,mayEdit} from "./permissionsUtils.js";

// Canonical duty from the administrator-controlled linked membership. The deputy
// and command staff are deliberately not equivalent to the commander.
export const isCommander=member=>!!member&&(
  member.uloga==="Zapovjednik"||
  (Array.isArray(member.duznosti)&&member.duznosti.includes("Zapovjednik"))||
  member.duznosti==="Zapovjednik"
);
export const isInterventionLocked=event=>event?.interventionLock?.locked===true;
export const mayUnlockIntervention=(session,member)=>mayView(session,"dogadaji")&&(
  ["admin","superadmin"].includes(session.role)||
  !!session.clanId&&member?.id===session.clanId&&isCommander(member)
);
export const mayLockIntervention=session=>mayEdit(session,"dogadaji");
