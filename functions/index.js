const { onRequest } = require("firebase-functions/v2/https");

const YT_KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";

function parseYouTubeI(data) {
  const out = [];
  const seen = new Set();
  const walk = (o) => {
    if (!o || typeof o !== "object") return;
    if (o.videoId && o.title && o.title.runs && !seen.has(o.videoId)) {
      seen.add(o.videoId);
      out.push({
        id: o.videoId,
        title: o.title.runs.map((r) => r.text).join(""),
        channel:
          (o.longBylineText && o.longBylineText.runs?.[0]?.text) ||
          (o.ownerText && o.ownerText.runs?.[0]?.text) ||
          "YouTube",
        cover: `https://i.ytimg.com/vi/${o.videoId}/hqdefault.jpg`,
      });
    }
    Object.values(o).forEach(walk);
  };
  walk(data);
  return out.slice(0, 15);
}

// Limite d'appels : 30 requêtes/minute/IP (anti-abus), en mémoire.
const hits = new Map();
const RATE_LIMIT = 30;
const WINDOW_MS = 60 * 1000;
function rateLimited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  hits.set(ip, arr);
  if (arr.length >= RATE_LIMIT) return true;
  arr.push(now);
  return false;
}

// CORS restreint à l'origine de l'application (plus de « cors: true » ouvert à tous)
exports.youtubeSearch = onRequest(
  { cors: { origin: ["https://ustify-a27ea.web.app"] } },
  async (req, res) => {
  const q = (req.query.q || "").toString().trim();
  if (!q) return res.json([]);
  if (req.method !== "GET") return res.status(405).json({ error: "method not allowed" });
  if (rateLimited(req.ip || "unknown")) return res.status(429).json({ error: "trop de requêtes, réessayez dans une minute" });
  try {
    const r = await fetch(
      `https://www.youtube.com/youtubei/v1/search?key=${YT_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          context: {
            client: {
              clientName: "WEB",
              clientVersion: "2.20241101.00.00",
              hl: "fr",
              gl: "FR",
            },
          },
          query: q,
        }),
      }
    );
    const data = await r.json();
    res.json(parseYouTubeI(data));
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
  }
);

// ============================================================================
// downloadTrack : téléchargement CÔTÉ SERVEUR d'un morceau YouTube dans
// Firestore (tracks/yt_<videoId> + chunks base64), appelé par l'appli web.
// Le navigateur ne pouvant pas lire les octets googlevideo (pas de CORS),
// c'est la fonction qui télécharge l'audio et écrit la bibliothèque locale.
// ============================================================================
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");

initializeApp();
const db = getFirestore();

const INVIDIOUS_HOSTS = [
  "https://yt.chocolatemoo53.com",
  "https://invidious.private.coffee",
  "https://iv.melmac.space",
  "https://invidious.f5.si",
  "https://yewtu.be",
  "https://invidious.darkness.services",
  "https://iv.datura.network",
  "https://invidious.jing.rocks",
];
const PIPED_HOSTS = [
  "https://pipedapi.kavin.rocks",
  "https://pipedapi.adminforge.de",
  "https://api.piped.private.coffee",
  "https://pipedapi.reallyaweso.me",
  "https://pipedapi.leptons.xyz",
  "https://pipedapi.darkness.services",
];
const INNERTUBE_CLIENTS = [
  { clientName: "ANDROID", clientVersion: "19.09.37", androidSdkVersion: 30 },
  { clientName: "IOS", clientVersion: "19.09.3", deviceMake: "Apple", deviceModel: "iPhone16,2", osName: "iOS", osVersion: "18.3.1" },
  { clientName: "TVHTML5", clientVersion: "7.20240304.10.00" },
  { clientName: "WEB", clientVersion: "2.20240726.00.00" },
];
const CHUNK = 700000; // caractères base64 par chunk (< 1 Mo/doc)
const MAX_BYTES = 20 * 1024 * 1024;

async function resolveAudioUrls(videoId) {
  const urls = [];
  const jobs = [];
  for (const h of INVIDIOUS_HOSTS) {
    jobs.push((async () => {
      const r = await fetch(`${h}/api/v1/videos/${videoId}`, { signal: AbortSignal.timeout(6000) });
      if (!r.ok) throw 0;
      const d = await r.json();
      const auds = (d.adaptiveFormats || []).filter((f) => (f.type || "").startsWith("audio") && f.url);
      urls.push(`${h}/latest_version?id=${videoId}&itag=140&local=true`);
      urls.push(...auds.slice(0, 2).map((f) => f.url));
    })().catch(() => {}));
  }
  for (const h of PIPED_HOSTS) {
    jobs.push((async () => {
      const r = await fetch(`${h}/streams/${videoId}`, { signal: AbortSignal.timeout(6000) });
      if (!r.ok) throw 0;
      const d = await r.json();
      const auds = (d.audioStreams || []).filter((a) => a.url);
      urls.push(...auds.slice(0, 2).map((a) => a.url));
    })().catch(() => {}));
  }
  for (const cl of INNERTUBE_CLIENTS) {
    jobs.push((async () => {
      const r = await fetch(`https://www.youtube.com/youtubei/v1/player?key=${YT_KEY}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ context: { client: { hl: "fr", gl: "FR", ...cl } }, videoId, contentCheckOk: true, racyCheckOk: true }),
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) throw 0;
      const d = await r.json();
      const sd = d.streamingData || {};
      if (d.playabilityStatus && d.playabilityStatus.status && d.playabilityStatus.status !== "OK") throw 0;
      const fmts = [...(sd.adaptiveFormats || []), ...(sd.formats || [])].filter((f) => f.url && (!f.mimeType || f.mimeType.includes("audio")));
      fmts.sort((a, b) => ((a.itag === "140" || a.itag === "251") ? 0 : 1) - ((b.itag === "140" || b.itag === "251") ? 0 : 1));
      urls.push(...fmts.slice(0, 3).map((f) => f.url));
    })().catch(() => {}));
  }
  await Promise.all(jobs);
  return [...new Set(urls)];
}

async function downloadAudio(urls) {
  for (const u of urls.slice(0, 10)) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(45000) });
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length >= 50 * 1024 && buf.length <= MAX_BYTES) return buf;
    } catch (e) { /* url suivante */ }
  }
  return null;
}

exports.downloadTrack = onRequest(
  { cors: { origin: ["https://ustify-a27ea.web.app"] }, timeoutSeconds: 180, memory: "1GiB", maxInstances: 5 },
  async (req, res) => {
    if (req.method === "OPTIONS") return res.status(204).send("");
    if (req.method !== "POST") return res.status(405).json({ error: "method not allowed" });
    // Authentification : jeton Firebase de l'utilisateur connecté
    const m = String(req.headers.authorization || "").match(/^Bearer (.+)$/);
    if (!m) return res.status(401).json({ error: "non authentifié" });
    let uid;
    try {
      uid = (await getAuth().verifyIdToken(m[1])).uid;
    } catch (e) {
      return res.status(401).json({ error: "jeton invalide" });
    }
    if (rateLimited(req.ip || "unknown")) return res.status(429).json({ error: "trop de requêtes, réessayez dans une minute" });
    const { videoId, title, artist, cover, duration } = req.body || {};
    if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(String(videoId))) return res.status(400).json({ error: "videoId invalide" });

    const docId = "yt_" + videoId;
    const ref = db.collection("tracks").doc(docId);
    try {
      const snap = await ref.get();
      if (snap.exists && snap.data().type === "downloaded") {
        return res.json({ ok: true, id: docId, already: true });
      }
      const urls = await resolveAudioUrls(videoId);
      if (!urls.length) return res.status(422).json({ error: "aucune source disponible" });
      const buf = await downloadAudio(urls);
      if (!buf) return res.status(422).json({ error: "téléchargement impossible" });

      const b64 = buf.toString("base64");
      const chunks = [];
      for (let i = 0; i < b64.length; i += CHUNK) chunks.push(b64.slice(i, i + CHUNK));
      await ref.set({
        title: title || videoId,
        artist: artist || "Inconnu",
        cover: cover || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        duration: Number(duration) || 0,
        youtubeId: videoId,
        chunks: chunks.length,
        size: buf.length,
        type: "downloaded",
        uploadedBy: uid,
        createdAt: FieldValue.serverTimestamp(),
      });
      for (let i = 0; i < chunks.length; i += 8) {
        const batch = db.batch();
        chunks.slice(i, i + 8).forEach((c, k) => {
          batch.set(db.collection("tracks").doc(docId).collection("chunks").doc(String(i + k)), { data: c });
        });
        await batch.commit();
      }
      const check = await ref.collection("chunks").count().get();
      if (check.data().count < chunks.length) throw new Error("chunks incomplets");
      return res.json({ ok: true, id: docId, size: buf.length, chunks: chunks.length });
    } catch (e) {
      return res.status(500).json({ error: String(e && e.message || e) });
    }
  }
);
