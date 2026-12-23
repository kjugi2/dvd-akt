/* Small, dependency-free outline icons shared by navigation and the dashboard. */
const shapes={
  pin:<><path d="M12 22s-7-8-7-13a7 7 0 1 1 14 0c0 5-7 13-7 13z"/><circle cx="12" cy="9" r="2"/></>,
  qr:<><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h4v4h-7z"/></>,
  fuel:<><rect x="3" y="3" width="12" height="18" rx="2"/><path d="M6 6h6v6H6zM15 14h2l2 3h2v-8l-3-3"/></>,
  home:<><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></>,
  calendar:<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18M7 14h3m4 0h3m-10 4h3"/></>,
  equipment:<><path d="m3 7 9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10M7.5 5l9 4"/></>,
  list:<><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h1m3 0h4M8 12h1m3 0h4M8 16h1m3 0h4"/></>,
  chart:<><path d="M4 3v17h17M8 16v-5m5 5V6m5 10v-8"/></>,
  users:<><circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v2"/></>,
  truck:<><path d="M3 6h12v10H3zM15 10h4l3 4v2h-7"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/></>,
  clipboard:<><rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6m-6 4h6"/></>,
  loan:<><path d="M3 10v8l9 4 9-4v-8M3 10l9 4 9-4M12 14v8M3 10l-1-5 9-3 1 5 1-5 9 3-1 5M12 7l-4 2"/></>,
  checkbook:<><rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="m8 14 3 3 5-6"/></>,
  boxes:<><rect x="8" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/><path d="M12 3v3M7 13v3m10-3v3"/></>,
  shield:<><path d="M12 3 3 7v5c0 5 4 8 9 10 5-2 9-5 9-10V7z"/><path d="m8 12 3 3 5-6"/></>,
  document:<><path d="M6 3h8l5 5v13H6zM14 3v5h5M9 12h7m-7 4h7"/></>,
  youth:<><circle cx="12" cy="6" r="3"/><path d="M5 11h14m-7 0v5m0 0-5 5m5-5 5 5"/></>,
  key:<><circle cx="8" cy="9" r="4"/><path d="m11 12 9 9m-4-4 3-3m-6 0 3-3"/></>,
  backup:<><path d="M4 13v7h16v-7M12 3v12m-5-5 5 5 5-5"/><path d="M7 20h10"/></>,
  plus:<path d="M12 5v14M5 12h14"/>,
  wrench:<path d="M14 7a5 5 0 0 0-6-4l4 4-4 4-4-4a5 5 0 0 0 6 6l8 8a2 2 0 0 0 3-3l-8-8z"/>,
  warning:<><path d="M12 3 2 21h20zM12 9v5m0 3h.01"/></>,
  heart:<><path d="M20 5c-3-3-7-1-8 2-1-3-5-5-8-2-4 4 0 10 8 16 8-6 12-12 8-16z"/><path d="M3 12h5l2-4 3 7 2-3h6"/></>,
  gauge:<><path d="M3 16a9 9 0 1 1 18 0v3H3zM12 16l4-5"/><path d="M6 13h.01M12 7h.01M18 13h.01"/></>,
  sun:<><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>,
  moon:<path d="M20 15.5A9 9 0 0 1 8.5 4 9 9 0 1 0 20 15.5z"/>,
  settings:<><circle cx="12" cy="12" r="3"/><path d="m9 3-.8 2.8-2.7.4-1.6 2.7 1.8 2.1-.1 2.1-1.7 2.1 1.6 2.7 2.7.4.8 2.7h3.3l.8-2.7 2.7-.4 1.6-2.7-1.7-2.1v-2.1l1.7-2.1-1.6-2.7-2.7-.4L12 3z" transform="translate(1.5)"/></>,
  logout:<><path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M9 12h12m-5-5 5 5-5 5"/></>,
  building:<><path d="M4 21h16M6 21V8l6-5 6 5v13M10 21v-6h4v6M9 10h.01M15 10h.01"/></>,
  chevronDown:<path d="m6 9 6 6 6-6"/>,
  chevron:<path d="m9 6 6 6-6 6"/>,
  clock:<><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
};
export const MODULE_ICONS=Object.freeze({
  prijedlozi:"document",zadaci:"clipboard",kalendar:"calendar",najamDoma:"building",preglediVozila:"checkbook",popisOpreme:"boxes",qrOprema:"qr",gorivo:"fuel",osobnaOprema:"shield",hidranti:"pin",
  dogadaji:"calendar",oprema:"equipment",aktivnosti:"list",statistika:"chart",
  clanovi:"users",podmladak:"youth",vozila:"truck",kilometraza:"gauge",odrzavanjeVozila:"wrench",zaduzenja:"clipboard",posudbe:"loan",
  kontrolnaKnjiga:"checkbook",inventar:"boxes",atesti:"shield",izvjestajiSjednica:"document",
});
export default function FireTrackIcon({name,size=18,className=""}){
  return <svg className={"ft-line-icon"+(className?" "+className:"")} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{shapes[name]||shapes.document}</svg>;
}
