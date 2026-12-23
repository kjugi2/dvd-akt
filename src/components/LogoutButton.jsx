// src/components/LogoutButton.jsx
import { disablePush } from "../pwa/pushClient";
import { signOut } from "firebase/auth";
import { auth } from "../lib/firebase";
import FireTrackIcon from "./FireTrackIcon";

export default function LogoutButton() {
  async function doLogout() {
    try {
      if(auth.currentUser)await disablePush(auth.currentUser.uid).catch(()=>{});
      await signOut(auth);
    } catch (e) {
      console.error("[Logout] failed:", e);
      alert("Odjava nije uspjela (vidi Console).");
    }
  }

  return (
    <button
      type="button"
      onClick={doLogout}
      className="ft-logout-button"
      aria-label="Odjava"
      title="Odjava"
    >
      <FireTrackIcon name="logout" size={17} />
      <span>Odjava</span>
    </button>
  );
}
