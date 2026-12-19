// src/components/LogoutButton.jsx
import { signOut } from "firebase/auth";
import { auth } from "../lib/firebase";

export default function LogoutButton() {
  async function doLogout() {
    try {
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
      style={{
        marginLeft: 8,
        padding: "6px 10px",
        borderRadius: 8,
        border: "none",
        cursor: "pointer",
        fontWeight: 700,
        background: "#dc2626",
        color: "#fff",
      }}
      title="Odjava"
    >
      Odjava
    </button>
  );
}
