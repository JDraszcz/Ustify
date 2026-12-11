import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  increment,
  serverTimestamp,
} from "firebase/firestore";
import {
  signInWithEmailAndPassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
  sendPasswordResetEmail,
} from "firebase/auth";
import { auth, db, configured } from "./firebase";

// Seuls ces deux comptes peuvent ouvrir la page /admin (vérification du
// mot de passe du compte en plus de la session, côté interface).
export const ADMIN_EMAILS = ["j.draszcz@outlook.fr", "testeur9x2k@example.com"];

export function isAdminEmail(email) {
  return ADMIN_EMAILS.includes(String(email || "").toLowerCase());
}

// Ajoute `seconds` au temps d'écoute total de l'utilisateur connecté.
export async function addListenSeconds(seconds) {
  if (!configured || !db || !auth?.currentUser || !seconds) return;
  try {
    await setDoc(
      doc(db, "userStats", auth.currentUser.uid),
      {
        userId: auth.currentUser.uid,
        totalSeconds: increment(seconds),
        lastActiveAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (e) { /* non bloquant : on ignore */ }
}

// Vérifie le mot de passe du compte connecté : d'abord par ré-authentification
// directe sur le compte (insensible à la casse de l'email), puis en re-connexion
// email/mot de passe en secours. Retourne { ok, code }.
export async function verifyAdminPassword(password) {
  if (!configured || !auth?.currentUser || !password) return { ok: false, code: "missing" };
  const u = auth.currentUser;
  try {
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, password));
    return { ok: true, code: null };
  } catch (e) {
    try {
      await signInWithEmailAndPassword(auth, u.email, password);
      return { ok: true, code: null };
    } catch (e2) {
      return { ok: false, code: (e2 && e2.code) || (e && e.code) || "unknown" };
    }
  }
}

// Envoie un email de réinitialisation de mot de passe au compte connecté
export async function sendAdminPasswordReset() {
  if (!configured || !auth?.currentUser?.email) return false;
  try {
    await sendPasswordResetEmail(auth, auth.currentUser.email);
    return true;
  } catch (e) {
    return false;
  }
}

// --- Lecture réservée à l'admin (page /admin) ---

export async function adminFetchUsers() {
  if (!configured || !db) return [];
  const snap = await getDocs(collection(db, "users"));
  return snap.docs.map((d) => ({ uid: d.id, ...(d.data() || {}) }));
}

export async function adminFetchStats() {
  if (!configured || !db) return {};
  const snap = await getDocs(collection(db, "userStats"));
  const map = {};
  snap.docs.forEach((d) => {
    map[d.id] = d.data() || {};
  });
  return map;
}

export async function adminFetchTracks() {
  if (!configured || !db) return [];
  const snap = await getDocs(collection(db, "tracks"));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }));
}

// Met à jour les métadonnées d'un morceau importé (admin)
export async function adminUpdateTrack(trackId, patch) {
  if (!configured || !db || !trackId || !patch) return false;
  try {
    await updateDoc(doc(db, "tracks", trackId), patch);
    return true;
  } catch (e) {
    return false;
  }
}

// Supprime un morceau importé : chunks + document (admin)
export async function adminDeleteTrack(trackId) {
  if (!configured || !db || !trackId) return false;
  try {
    const chunksSnap = await getDocs(collection(db, "tracks", trackId, "chunks"));
    for (let i = 0; i < chunksSnap.docs.length; i += 8) {
      const batch = writeBatch(db);
      chunksSnap.docs.slice(i, i + 8).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, "tracks", trackId));
    return true;
  } catch (e) {
    return false;
  }
}

// 3725 -> "1 h 02 min"
export function formatListenTime(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h} h ${String(m).padStart(2, "0")} min`;
  if (m > 0) return `${m} min ${String(sec).padStart(2, "0")} s`;
  return `${sec} s`;
}

export function formatDate(ts) {
  try {
    const d = ts && ts.toDate ? ts.toDate() : ts ? new Date(ts) : null;
    if (!d || isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch (e) {
    return "—";
  }
}

export function formatSize(bytes) {
  if (!bytes || isNaN(bytes)) return "—";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${bytes} o`;
}
