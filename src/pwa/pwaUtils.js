export function isAppleMobile(nav=globalThis.navigator){
  return !!nav && (/iPhone|iPad|iPod/i.test(nav.userAgent||"") || (/Mac/i.test(nav.platform||"") && nav.maxTouchPoints>1));
}
export function installedMode(nav=globalThis.navigator,match=globalThis.matchMedia?.bind(globalThis)){
  return nav?.standalone===true || (typeof match==="function" && match("(display-mode: standalone)").matches) || false;
}
export function installHelp(nav){
  if(isAppleMobile(nav)) return "Otvori FireTrack u Safariju, dodirni Dijeli, zatim Dodaj na početni zaslon i potvrdi Dodaj.";
  if(/Android/i.test(nav?.userAgent||"")) return "U Chromeu otvori izbornik ⋮ i odaberi Instaliraj aplikaciju ili Dodaj na početni zaslon.";
  return "U Chromeu ili Edgeu potraži ikonu za instalaciju u adresnoj traci ili opciju za instalaciju aplikacije u izborniku preglednika.";
}
