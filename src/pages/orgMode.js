// Vrsta društva ograničava funkcije, ne identitet ili pojedinačne dozvole.
export const ORG_TYPES={standard:"Standardno društvo",youth:"Podmladak i mladež"};
export const orgType=value=>value==="youth"?"youth":"standard";
export const isYouthOrg=session=>session?.orgType==="youth";
export const YOUTH_MODULES=["oglasnaPloca","postavkeDrustva","kalendar","dogadaji","statistika","clanovi","podmladak","izvjestajiSjednica"];
export const YOUTH_DATA=["kalendarOdazivi","kalendarStanje","profileChanges","accountAudit","postavkeIzvjestaja","members","puniPrikaz"];
export const moduleEnabled=(type,key)=>orgType(type)!=="youth"||[...YOUTH_MODULES,...YOUTH_DATA].includes(key);
export const YOUTH_LABELS={dogadaji:"Aktivnosti",clanovi:"Članovi i mentori",podmladak:"Djeca i mladež",izvjestajiSjednica:"Izvještaji o aktivnostima"};
export const YOUTH_MEMBER_ROLES=["Podmladak","Mladež","Voditelj podmlatka i mladeži","Mentor","Pomoćnik mentora"];
export const YOUTH_ACTIVITY_TYPES=["Vježba","Natjecanje","Edukacija","Izlet","Druženje","Ostalo"];
export const isMentor=member=>YOUTH_MEMBER_ROLES.slice(2).includes(member?.uloga);
export const youthNoticeType=type=>["events","calendar","members","profile","board","reports"].includes(type);
export const YOUTH_BACKUP_KEYS=["clanovi","dogadaji","kalendar","oglasnaPloca","postavke","izvjestaji"];
