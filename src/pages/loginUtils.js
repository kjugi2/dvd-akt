export function isMobileDevice(nav=globalThis.navigator){
  if(!nav)return false;
  return nav.userAgentData?.mobile===true || /Android|iPhone|iPad|iPod|Windows Phone/i.test(nav.userAgent||"") || (/Mac/i.test(nav.platform||"") && nav.maxTouchPoints>1);
}
export const REMEMBER_KEY="firetrack:remember-mobile-uid";
export const rememberAllowed=(mobile,checked,isSuperAdmin=false)=>!!(mobile&&checked&&!isSuperAdmin);
export const loginDestination=(orgId,superAdmin,from)=>{
  const base=superAdmin?"/superadmin":"/app/"+encodeURIComponent(orgId);
  const isEquipment=typeof from==="string"&&/^\/app\/[a-zA-Z0-9_-]+\/(popis-opreme|qr-oprema)\?/.test(from);
  const isTerminal=typeof from==="string"&&/^\/app\/[a-zA-Z0-9_-]+\/terminal$/.test(from);
  const isNotifications=typeof from==="string"&&/^\/app\/[a-zA-Z0-9_-]+\/obavijesti$/.test(from);
  return (isEquipment||isTerminal||isNotifications)&&(superAdmin||from.startsWith(base+"/"))?from:base;
};
export function authError(code){
  switch(code){
    case "auth/invalid-email":return "E-mail adresa nije ispravna.";
    case "auth/user-not-found":case "auth/invalid-credential":case "auth/wrong-password":return "Pogrešan e-mail ili lozinka.";
    case "auth/too-many-requests":return "Previše pokušaja. Pokušaj kasnije.";
    case "auth/popup-closed-by-user":case "auth/cancelled-popup-request":return "Google prijava je prekinuta.";
    case "auth/popup-blocked":return "Preglednik je blokirao Google prozor. Dopusti skočne prozore ili se prijavi lozinkom.";
    case "auth/unauthorized-domain":case "auth/operation-not-allowed":return "Google prijava nije omogućena za ovu adresu. Javi se administratoru.";
    case "auth/account-exists-with-different-credential":case "auth/email-already-in-use":return "Prijavi se postojećim načinom prijave pa poveži Google račun u Mojem profilu.";
    case "auth/credential-already-in-use":return "Ovaj Google račun već je povezan s drugim računom. Računi nisu spojeni niti izbrisani.";
    case "auth/requires-recent-login":return "Radi sigurnosti odjavi se i ponovno prijavi prije ove radnje.";
    case "auth/provider-already-linked":return "Google račun već je povezan.";
    case "permission-denied":return "Nemaš aktivan pristup DVD-u. Javi se administratoru.";
    default:return "Radnja nije uspjela. Pokušaj ponovno.";
  }
}
