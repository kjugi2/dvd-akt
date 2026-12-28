import {SUPERADMIN_UID} from "../constants/superAdmin.js";
// src/lib/firebase.js
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import {
  getAuth,
  setPersistence,
  browserSessionPersistence,
  onAuthStateChanged,
} from "firebase/auth";

import { isMobileDevice, REMEMBER_KEY } from "../pages/loginUtils";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);
export const auth = getAuth(app);

// ✅ authReady: resolve čim Firebase kaže “ovo je user (ili null)”
let resolveAuthReady;
export const authReady = new Promise((resolve) => {
  resolveAuthReady = resolve;
});

let initialized=false;
onAuthStateChanged(auth, async (user) => {
  if(initialized)return;
  initialized=true;
  // Migrate old persistent sessions unless the current personal mobile device opted in.
  let remembered=false;
  try { remembered=!!user&&isMobileDevice()&&user.uid!==SUPERADMIN_UID&&localStorage.getItem(REMEMBER_KEY)===user.uid; } catch {}
  if(!remembered){
    try { await setPersistence(auth,browserSessionPersistence); } catch { /* sign-in selects persistence again and fails closed on error */ }
  }
  resolveAuthReady(auth.currentUser ?? null);
});
