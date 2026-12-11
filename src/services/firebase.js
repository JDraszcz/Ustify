import { initializeApp, getApps } from "firebase/app";
import { getAuth, setPersistence, browserLocalPersistence } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import config from "../../firebaseConfig";

export const configured = !!(
  config &&
  config.apiKey &&
  !String(config.apiKey).includes("VOTRE")
);

export const app = configured
  ? getApps().length
    ? getApps()[0]
    : initializeApp(config)
  : null;

export const auth = app ? getAuth(app) : null;

// Session persistante : on reste connecté jusqu'à la déconnexion explicite.
if (auth) {
  setPersistence(auth, browserLocalPersistence).catch(() => {});
}
export const db = app ? getFirestore(app) : null;
