// ============================================================================
// localLibrary.js — BIBLIOTHÈQUE LOCALE : téléchargement des titres YouTube
// dans la base (Firestore) pour les rejouer ensuite instantanément.
//
// FONCTIONNALITÉ ISOLÉE / SUPPRIMABLE :
//   - Pour la désactiver sans rien supprimer : passer LOCAL_LIBRARY_ENABLED
//     à false ci-dessous, ou exécuter dans la console :
//       localStorage.setItem("ustifyLocalLibrary", "off")
//   - Pour la supprimer proprement : supprimer ce fichier + les lignes
//     "localLibrary" dans src/context/PlayerContext.js + la section
//     "Télécharger via URL" dans src/screens/AdminScreen.js.
//
// STOCKAGE : document "tracks/yt_<videoId>" (type: "downloaded") + audio en
// chunks base64 dans "tracks/yt_<videoId>/chunks/<n>" (même schéma que les
// musiques importées, limite 1 Mo/doc Firestore).
// ============================================================================

import {
  doc,
  setDoc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  orderBy,
  limit,
  writeBatch,
  deleteDoc,
  serverTimestamp,
} from "firebase/firestore";

import { db, auth, configured } from "./firebase";
import { getYouTubeStreamUrls, cobaltUrls, rankProxies, benchmarkProxies } from "./search";

// Désactivation d'urgence (ne supprime rien, tout devient no-op)
export const LOCAL_LIBRARY_ENABLED = (() => {
  try {
    if (window.localStorage.getItem("ustifyLocalLibrary") === "off") return false;
  } catch (e) { /* localStorage indisponible */ }
  return true;
})();

const CHUNK = 700000; // caractères base64 par chunk (~525 Ko binaires, < 1 Mo/doc)
const MAX_BYTES = 20 * 1024 * 1024; // on ne télécharge pas au-delà de 20 Mo
const MIN_BYTES = 50 * 1024;

// Proxys CORS capables de relayer des flux binaires (audio). L'ordre compte :
// les plus fiables d'abord. Un proxy mort est blacklisté 24 h (voir plus bas).
const BIN_PROXIES = [
  (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`,
  (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
  (u) => `https://proxy.corsfix.com/?${encodeURIComponent(u)}`,
  (u) => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
  (u) => `https://api.cors.lol/?url=${encodeURIComponent(u)}`,
  (u) => `https://cors.eu.org/${encodeURIComponent(u)}`,
];

const BAD_BIN_PROXY_KEY = "ustifyBadBinProxies";
function badBinProxies() {
  try {
    const o = JSON.parse(window.localStorage.getItem(BAD_BIN_PROXY_KEY) || "{}");
    return new Set(Object.keys(o).filter((k) => Date.now() - o[k] < 24 * 60 * 60 * 1000));
  } catch (e) { return new Set(); }
}
function markBadBinProxy(fn) {
  try {
    const host = new URL(fn("https://x")).host;
    const o = JSON.parse(window.localStorage.getItem(BAD_BIN_PROXY_KEY) || "{}");
    o[host] = Date.now();
    window.localStorage.setItem(BAD_BIN_PROXY_KEY, JSON.stringify(o));
  } catch (e) { /* non bloquant : on ignore */ }
}
function activeBinProxies() {
  const bad = badBinProxies();
  // Classés par le benchmark : meilleur taux de succès d'abord, puis latence
  return rankProxies(BIN_PROXIES.filter((p) => {
    try { return !bad.has(new URL(p("https://x")).host); } catch (e) { return true; }
  }));
}

// Benchmark de TOUS les proxys (GET CORS + binaires) : 25 requêtes identiques
// chacun, classement persisté (taux de succès d'abord, puis latence).
export function benchmarkAllProxies(n = 25, target) {
  return benchmarkProxies(n, target, BIN_PROXIES);
}

// caches en mémoire (session)
const docCache = new Map(); // videoId -> true/false
const urlCache = new Map(); // videoId -> blob URL
const downloading = new Set(); // videoId en cours de téléchargement

// Log de debug des téléchargements (visible dans la console / via __ustifyDlLog)
if (typeof window !== "undefined") window.__ustifyDlLog = window.__ustifyDlLog || [];
function dlLog(entry) {
  try {
    if (typeof window !== "undefined") {
      window.__ustifyDlLog.push({ t: Date.now(), ...entry });
      if (window.__ustifyDlLog.length > 60) window.__ustifyDlLog.shift();
    }
  } catch (e) { /* non bloquant : on ignore */ }
}

export function libDocId(videoId) {
  return `yt_${videoId}`;
}

// Extrait un videoId depuis une URL YouTube (watch, youtu.be, shorts, embed,
// /live) ou depuis un videoId brut (11 caractères).
export function extractYouTubeId(str) {
  if (!str) return null;
  const s = String(str).trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
  const m = s.match(
    /(?:youtube\.com\/(?:watch\?[^#]*v=|shorts\/|embed\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  return m ? m[1] : null;
}

async function fetchT(url, timeout = 15000, init) {
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, { ...(init || {}), signal: ctrl.signal });
    return res;
  } finally {
    clearTimeout(to);
  }
}

// Le titre est-il déjà téléchargé dans la base ?
export async function libraryHas(videoId) {
  if (!LOCAL_LIBRARY_ENABLED || !configured || !db || !auth?.currentUser || !videoId)
    return false;
  if (docCache.has(videoId)) return docCache.get(videoId);
  try {
    const snap = await getDoc(doc(db, "tracks", libDocId(videoId)));
    const ok = snap.exists() && snap.data().type === "downloaded";
    docCache.set(videoId, ok);
    return ok;
  } catch (e) {
    return false;
  }
}

// Reconstitue le blob audio du titre téléchargé (URL objet jouable directement)
export async function getLibraryStreamUrl(videoId) {
  if (!LOCAL_LIBRARY_ENABLED || !configured || !db || !auth?.currentUser || !videoId)
    return null;
  if (urlCache.has(videoId)) return urlCache.get(videoId);
  if (!(await libraryHas(videoId))) return null;
  try {
    const snap = await getDocs(collection(db, "tracks", libDocId(videoId), "chunks"));
    const parts = snap.docs
      .sort((a, b) => Number(a.id) - Number(b.id))
      .map((d) => d.data().data || "");
    if (!parts.length) return null;
    const b64 = parts.join("");
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
    urlCache.set(videoId, url);
    return url;
  } catch (e) {
    return null;
  }
}

// Renvoie { id, url } si le titre est en bibliothèque et prêt à être joué
export async function getLibraryPlayable(videoId) {
  const url = await getLibraryStreamUrl(videoId);
  if (!url) return null;
  return { id: libDocId(videoId), url };
}

function bytesToBase64(bytes) {
  let bin = "";
  const SLICE = 0x8000;
  for (let i = 0; i < bytes.length; i += SLICE) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + SLICE));
  }
  return btoa(bin);
}

// Télécharge le binaire audio d'une URL de flux (direct d'abord, puis proxys)
async function fetchAudioBytes(urls, onProgress) {
  const proxies = activeBinProxies();
  for (const url of urls.slice(0, 10)) {
    // 1) direct (fonctionne dès qu'une source renvoie Access-Control-Allow-Origin)
    try {
      const res = await fetchT(url, 25000);
      if (res.ok) {
        const blob = await res.blob();
        if (blob.size >= MIN_BYTES && blob.size <= MAX_BYTES) {
          if (onProgress) onProgress({ phase: "fetch", done: blob.size, total: blob.size });
          return await blob.arrayBuffer();
        }
      }
    } catch (e) { /* on essaie les proxys */ }
    // 2) via proxys CORS (binaire brut)
    for (const p of proxies) {
      try {
        const res = await fetchT(p(url), 30000);
        if (!res.ok) continue;
        const blob = await res.blob();
        if (blob.size >= MIN_BYTES && blob.size <= MAX_BYTES) {
          if (onProgress) onProgress({ phase: "fetch", done: blob.size, total: blob.size });
          return await blob.arrayBuffer();
        }
      } catch (e) {
        markBadBinProxy(p); // proxy injoignable : on ne le retente plus pendant 24 h
      }
    }
  }
  return null;
}

// Téléchargement CÔTÉ SERVEUR via la Cloud Function downloadTrack (Blaze).
// Le navigateur ne peut pas lire les octets googlevideo (pas de CORS) : la
// fonction télécharge l'audio et écrit les chunks dans Firestore.
const DOWNLOAD_FN_URL =
  "https://us-central1-ustify-a27ea.cloudfunctions.net/downloadTrack";

async function downloadViaFunction(track) {
  if (!configured || !auth?.currentUser || !track || !track.youtubeId) return null;
  try {
    const token = await auth.currentUser.getIdToken();
    const res = await fetchT(
      DOWNLOAD_FN_URL,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({
          videoId: track.youtubeId,
          title: track.title || "",
          artist: track.artist || track.channel || "",
          cover: track.cover || "",
          duration: track.duration || 0,
        }),
      },
      150000
    );
    if (!res.ok) return null;
    const j = await res.json();
    if (j && j.ok) {
      docCache.set(track.youtubeId, true);
      return j.id;
    }
  } catch (e) { /* repli sur le téléchargement navigateur */ }
  return null;
}

// Télécharge un titre YouTube dans la base (doc "tracks/yt_<videoId>").
// Retourne l'id du document, ou null si échec. Ne fait rien si déjà présent.
export async function downloadTrackToLibrary(track, onProgress) {
  if (!LOCAL_LIBRARY_ENABLED || !configured || !db || !auth?.currentUser) return null;
  const videoId = track && track.youtubeId;
  if (!videoId || downloading.has(videoId)) return null;
  if (await libraryHas(videoId)) return libDocId(videoId);

  // 1) tentative côté serveur (Cloud Function) — la voie fiable
  dlLog({ phase: "try-function", videoId });
  const fnId = await downloadViaFunction(track);
  if (fnId) {
    dlLog({ phase: "done", videoId, id: fnId, via: "function" });
    if (onProgress) onProgress({ phase: "done", videoId, id: fnId });
    return fnId;
  }

  // 2) repli : téléchargement direct depuis le navigateur (relais CORS)
  downloading.add(videoId);
  dlLog({ phase: "start", videoId });
  try {
    if (onProgress) onProgress({ phase: "streams", videoId });
    const urls = await getYouTubeStreamUrls(videoId, false);
    if (!urls || !urls.length) { dlLog({ phase: "no-streams", videoId }); return null; }
    dlLog({ phase: "streams-ok", videoId, n: urls.length });

    if (onProgress) onProgress({ phase: "download", videoId });
    let buf = await fetchAudioBytes(urls, onProgress);
    if (!buf) {
      // Secours : URLs de téléchargement direct servies par cobalt (tunnel)
      try {
        const cobalt = await cobaltUrls(videoId);
        if (cobalt && cobalt.length) buf = await fetchAudioBytes(cobalt, onProgress);
      } catch (e) { /* non bloquant : on ignore */ }
    }
    if (!buf) { dlLog({ phase: "fetch-failed", videoId, nUrls: urls.length }); return null; }
    dlLog({ phase: "fetched", videoId, bytes: buf.byteLength });
    const bytes = new Uint8Array(buf);

    if (onProgress) onProgress({ phase: "encode", videoId, done: 0, total: bytes.length });
    const b64 = bytesToBase64(bytes);
    const chunks = [];
    for (let i = 0; i < b64.length; i += CHUNK) chunks.push(b64.slice(i, i + CHUNK));

    // Doc métadonnées (create uniquement : si un autre utilisateur a déjà
    // téléchargé ce titre entre-temps, la règle Firestore refuse et on
    // considère que c'est déjà en base)
    const ref = doc(db, "tracks", libDocId(videoId));
    try {
      await setDoc(ref, {
        title: track.title || videoId,
        artist: track.artist || track.channel || "Inconnu",
        cover: track.cover || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        duration: track.duration || 0,
        youtubeId: videoId,
        chunks: chunks.length,
        size: bytes.length,
        type: "downloaded",
        uploadedBy: auth.currentUser.uid,
        createdAt: serverTimestamp(),
      });
    } catch (e) {
      docCache.set(videoId, true); // déjà présent (créé par un autre compte)
      return libDocId(videoId);
    }

    if (onProgress) onProgress({ phase: "store", videoId, done: 0, total: chunks.length });
    try {
      for (let i = 0; i < chunks.length; i += 8) {
        const batch = writeBatch(db);
        chunks.slice(i, i + 8).forEach((c, k) => {
          batch.set(doc(db, "tracks", ref.id, "chunks", String(i + k)), { data: c });
        });
        await batch.commit();
        if (onProgress)
          onProgress({ phase: "store", videoId, done: Math.min(i + 8, chunks.length), total: chunks.length });
      }
      const check = await getDocs(collection(db, "tracks", ref.id, "chunks"));
      if (check.size < chunks.length) throw new Error("chunks incomplets");
    } catch (e) {
      try { await deleteDoc(ref); } catch (e2) { /* non bloquant : on ignore */ }
      return null;
    }

    docCache.set(videoId, true);
    dlLog({ phase: "done", videoId, id: ref.id });
    if (onProgress) onProgress({ phase: "done", videoId, id: ref.id });
    return ref.id;
  } catch (e) {
    dlLog({ phase: "error", videoId, err: String(e && e.message || e) });
    return null;
  } finally {
    downloading.delete(videoId);
  }
}

// Téléchargement automatique en arrière-plan quand un titre est joué
// (appelé par PlayerContext quand un flux démarre réellement).
export function autoDownloadTrack(track) {
  if (!LOCAL_LIBRARY_ENABLED || !track || !track.youtubeId) return;
  if (docCache.get(track.youtubeId)) return;
  if (downloading.has(track.youtubeId)) return;
  // fire-and-forget : aucune incidence sur la lecture en cours
  downloadTrackToLibrary(track).catch(() => {});
}

// Métadonnées d'une vidéo via oEmbed YouTube (titre + auteur), relayé par proxy
async function oembedMeta(videoId) {
  const target = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`;
  for (const p of BIN_PROXIES) {
    try {
      const res = await fetchT(p(target), 8000);
      if (!res.ok) continue;
      const j = await res.json();
      if (j && j.title)
        return { title: j.title, artist: j.author_name || "Inconnu" };
    } catch (e) { /* proxy suivant */ }
  }
  return null;
}

// Téléchargement manuel depuis une URL YouTube (style "Notube") :
// extrait le videoId, récupère titre/artiste, télécharge l'audio en base.
export async function downloadFromUrl(urlOrId, onProgress) {
  const videoId = extractYouTubeId(urlOrId);
  if (!videoId) return { error: "URL YouTube invalide" };
  if (!LOCAL_LIBRARY_ENABLED) return { error: "Bibliothèque locale désactivée" };
  if (await libraryHas(videoId)) return { id: libDocId(videoId), already: true };
  let meta = await oembedMeta(videoId);
  if (!meta) meta = { title: videoId, artist: "Inconnu" };
  const id = await downloadTrackToLibrary(
    {
      youtubeId: videoId,
      title: meta.title,
      artist: meta.artist,
      cover: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      duration: 0,
    },
    onProgress
  );
  if (!id) return { error: "Téléchargement impossible (aucune source disponible)" };
  return { id, title: meta.title, artist: meta.artist };
}

// Liste des titres téléchargés (admin + debug)
export async function listLibrary() {
  if (!configured || !db || !auth?.currentUser) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, "tracks"),
        where("type", "==", "downloaded"),
        orderBy("createdAt", "desc"),
        limit(300)
      )
    );
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (e) {
    return [];
  }
}

// Supprime un titre téléchargé de la base (chunks + document)
export async function removeFromLibrary(videoId) {
  if (!configured || !db || !auth?.currentUser || !videoId) return false;
  const ref = doc(db, "tracks", libDocId(videoId));
  try {
    const chunksSnap = await getDocs(collection(db, "tracks", ref.id, "chunks"));
    for (let i = 0; i < chunksSnap.docs.length; i += 8) {
      const batch = writeBatch(db);
      chunksSnap.docs.slice(i, i + 8).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await deleteDoc(ref);
    docCache.set(videoId, false);
    urlCache.delete(videoId);
    return true;
  } catch (e) {
    return false;
  }
}
