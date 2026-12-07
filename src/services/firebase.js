import { initializeApp, getApps } from "firebase/app";
import { getAuth } from "firebase/auth";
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
export const db = app ? getFirestore(app) : null;
