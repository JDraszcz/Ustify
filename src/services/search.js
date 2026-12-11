import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  orderBy,
  limit,
  serverTimestamp,
  increment,
  addDoc,
  arrayUnion,
  arrayRemove,
  updateDoc,
  writeBatch,
  deleteDoc,
} from "firebase/firestore";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
} from "firebase/auth";
import { Platform } from "react-native";
import { auth, db, configured } from "./firebase";
import config from "../../firebaseConfig";

const YT_KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";

// fetch avec timeout : un appel réseau qui pend ne doit jamais bloquer le lecteur
async function fetchT(url, opts, ms) {
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), ms || 8000);
  try {
    const res = await fetch(url, { ...(opts || {}), signal: ctrl.signal });
    return res;
  } finally {
    clearTimeout(to);
  }
}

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

async function directYouTubeI(q) {
  const res = await fetchT(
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
    },
    8000
  );
  return parseYouTubeI(await res.json());
}

// --- Recherche web sans backend -------------------------------------------
// Depuis un navigateur, l'API youtubei est bloquée par CORS et les proxys
// CORS publics sont instables. On passe par des instances Invidious
// (API /api/v1/search avec Access-Control-Allow-Origin: *), en découvrant
// la liste des instances vivantes via api.invidious.io.
// Grande liste d'instances Invidious publiques connues (découverte live en plus)
const INVIDIOUS_SEEDS = [
  "https://yt.chocolatemoo53.com",
  "https://invidious.private.coffee",
  "https://iv.melmac.space",
  "https://invidious.f5.si",
  "https://invidious.nerdvpn.de",
  "https://inv.nadeko.net",
  "https://invidious.tiekoetter.com",
  "https://invidious.jing.rocks",
  "https://inv.us.projectsegfau.lt",
  "https://invidious.privacyredirect.com",
  "https://yt.drgnz.club",
  "https://invidious.materialio.us",
  "https://invidious.darkness.services",
  "https://iv.ggtyler.dev",
  "https://invidious.protokolla.fi",
  "https://invidious.perennialte.ch",
  "https://yt.funami.tech",
  "https://invidious.0011.lt",
  "https://iv.datura.network",
  "https://invidious.einfachzocken.eu",
  "https://invidious.flokinet.to",
  "https://inv.tux.pizza",
  "https://yt.cdaut.de",
  "https://invidious.lunar.icu",
  "https://inv.in.projectsegfau.lt",
  "https://invidious.privacydev.net",
  "https://iv.nboeck.de",
  "https://invidious.0011.lt",
  "https://yt.oelrichsgarcia.de",
  "https://invidious.einfachzocken.eu",
  "https://invidious.adminforge.de",
  "https://iv.datura.network",
  "https://invidious.jing.rocks",
  "https://yt.cdaut.de",
  "https://invidious.flokinet.to",
  "https://inv.tux.pizza",
  "https://invidious.nikkosphere.com",
  "https://invidious.vern.cc",
];

// Sources secondaires Piped (API publique, CORS *) : secours recherche + flux
const PIPED_SEEDS = [
  "https://api.piped.private.coffee",
  "https://pipedapi.kavin.rocks",
  "https://pipedapi.reallyaweso.me",
  "https://pipedapi.adminforge.de",
  "https://pipedapi.leptons.xyz",
  "https://pipedapi-libre.kavin.rocks",
  "https://api.piped.yt",
  "https://pipedapi.palveluntarjoaja.eu",
  "https://pipedapi.ducks.party",
  "https://api.piped.projectsegfau.lt",
  "https://pipedapi.r4fo.com",
  "https://pipedapi.owacon.moe",
  "https://pipedapi.darkness.services",
  "https://pipedapi.syncpundit.io",
  "https://pipedapi.pfcd.me",
  "https://api.piped.owo.si",
];

// Listes d'hôtes persistées (12 h) : au lancement à froid, on n'attend plus
// api.invidious.io / piped-instances (souvent bloqués) pour avoir des hôtes.
const HOSTS_LS_KEY = "ustifyHostsV2";
const PIPED_LS_KEY = "ustifyPipedHostsV2";
const HOSTS_LS_TTL = 12 * 60 * 60 * 1000;
function lsReadHosts(key) {
  try {
    const e = JSON.parse(window.localStorage.getItem(key) || "null");
    if (e && Array.isArray(e.hosts) && e.hosts.length && Date.now() - e.ts < HOSTS_LS_TTL) {
      return e.hosts.filter((h) => typeof h === "string" && h.startsWith("https://"));
    }
  } catch (err) { /* non bloquant : on ignore */ }
  return null;
}
function lsWriteHosts(key, hosts) {
  try {
    window.localStorage.setItem(key, JSON.stringify({ ts: Date.now(), hosts }));
  } catch (err) { /* non bloquant : on ignore */ }
}

let pipedCache = { ts: 0, value: null };
async function pipedHosts() {
  const now = Date.now();
  if (pipedCache.value && now - pipedCache.ts < 5 * 60 * 1000) return pipedCache.value;
  const persisted = Platform.OS === "web" ? lsReadHosts(PIPED_LS_KEY) : null;
  const hosts = persisted ? [...persisted] : [...PIPED_SEEDS];
  try {
    const res = await fetchT("https://piped-instances.kavin.rocks/", null, 6000);
    if (res.ok) {
      const list = await res.json();
      for (const e of list || []) {
        const u = e && e.api_url;
        if (typeof u === "string" && u.startsWith("https://") && !hosts.includes(u)) hosts.push(u);
      }
    }
  } catch (e) { /* non bloquant : on ignore */ }
  const value = hosts.slice(0, 16);
  pipedCache = { ts: now, value };
  if (Platform.OS === "web") lsWriteHosts(PIPED_LS_KEY, value);
  return value;
}

// Gestion intelligente des hôtes Invidious : on mémorise le dernier hôte qui a
// répondu (localStorage) et on blacklist temporairement ceux qui échouent (CORS,
// réseau), pour ne plus générer d'erreurs console inutiles.
const GOOD_HOST_KEY = "ustifyGoodHost";
const BAD_HOSTS_KEY = "ustifyBadHosts";

function goodHost() {
  try {
    return window.localStorage.getItem(GOOD_HOST_KEY) || null;
  } catch (e) {
    return null;
  }
}
function setGoodHost(h) {
  try {
    window.localStorage.setItem(GOOD_HOST_KEY, h);
  } catch (e) { /* non bloquant : on ignore */ }
}
function markBadHost(h) {
  try {
    const o = JSON.parse(window.localStorage.getItem(BAD_HOSTS_KEY) || "{}");
    o[h] = Date.now();
    window.localStorage.setItem(BAD_HOSTS_KEY, JSON.stringify(o));
  } catch (e) { /* non bloquant : on ignore */ }
}
function badHosts() {
  try {
    const o = JSON.parse(window.localStorage.getItem(BAD_HOSTS_KEY) || "{}");
    return new Set(
      Object.keys(o).filter((k) => Date.now() - o[k] < 24 * 60 * 60 * 1000)
    );
  } catch (e) {
    return new Set();
  }
}

let hostsCache = { ts: 0, value: null };
async function invidiousHosts() {
  const now = Date.now();
  if (hostsCache.value && now - hostsCache.ts < 5 * 60 * 1000) {
    return hostsCache.value;
  }
  // Hôtes persistés de la session précédente : disponibles immédiatement,
  // même si api.invidious.io est injoignable au lancement.
  const persisted = Platform.OS === "web" ? lsReadHosts(HOSTS_LS_KEY) : null;
  const hosts = persisted ? [...persisted] : [...INVIDIOUS_SEEDS];
  try {
    const res = await fetchT("https://api.invidious.io/instances.json", null, 6000);
    if (res.ok) {
      const list = await res.json();
      for (const entry of list || []) {
        const uri = Array.isArray(entry) ? entry[0] : entry.uri;
        const info = Array.isArray(entry) ? entry[1] : entry;
        if (
          info && info.api && info.cors && info.type === "https" &&
          typeof uri === "string" && uri.startsWith("https://") &&
          !hosts.includes(uri)
        ) {
          hosts.push(uri);
        }
      }
    }
  } catch (e) { /* non bloquant : on ignore */ }
  // D'abord le dernier hôte fonctionnel, puis les autres (hors blacklist)
  const good = goodHost();
  const bad = badHosts();
  const ordered = [
    ...(good && hosts.includes(good) ? [good] : []),
    ...hosts.filter((h) => h !== good && !bad.has(h)),
  ];
  const value = ordered.slice(0, 16);
  hostsCache = { ts: now, value };
  if (Platform.OS === "web") lsWriteHosts(HOSTS_LS_KEY, value);
  return value;
}

// Préchauffage des sources au lancement : peuple les caches d'hôtes et
// revalide le dernier hôte fonctionnel pour que la 1re recherche/lecture
// parte instantanément sur une source sûre.
export async function warmSources() {
  try {
    const hosts = await invidiousHosts();
    await pipedHosts();
    const probe = async (h) => {
      try {
        const res = await fetchT(
          `${h}/api/v1/search?q=top&type=video&page=1`,
          null,
          3000
        );
        if (res.ok) {
          setGoodHost(h);
          return true;
        }
      } catch (e) { /* non bloquant : on ignore */ }
      return false;
    };
    const seen = new Set();
    const cands = [goodHost(), ...hosts.slice(0, 5)].filter((h) => h && !seen.has(h) && seen.add(h));
    for (const h of cands) {
      if (await probe(h)) break;
    }
  } catch (e) { /* non bloquant : on ignore */ }
}

// Cache des URLs de flux (mémoire + localStorage) pour démarrer la lecture
// instantanément quand l'utilisateur clique sur un résultat déjà préchauffé.
const streamCache = new Map();
const STREAM_TTL = 60 * 60 * 1000; // 1 h (les URLs signées expirent ~6 h)

function cacheRead(videoId) {
  const m = streamCache.get(videoId);
  if (m && Date.now() - m.ts < STREAM_TTL) return m.urls;
  try {
    const s = JSON.parse(window.localStorage.getItem("ustifyStreams") || "{}");
    const e = s[videoId];
    if (e && Date.now() - e.ts < STREAM_TTL) {
      streamCache.set(videoId, e);
      return e.urls;
    }
  } catch (e) { /* non bloquant : on ignore */ }
  return null;
}

function cacheWrite(videoId, urls) {
  const e = { urls, ts: Date.now() };
  streamCache.set(videoId, e);
  try {
    const s = JSON.parse(window.localStorage.getItem("ustifyStreams") || "{}");
    s[videoId] = e;
    window.localStorage.setItem("ustifyStreams", JSON.stringify(s));
  } catch (err) { /* non bloquant : on ignore */ }
}

export function getCachedYouTubeStreams(videoId) {
  return cacheRead(videoId);
}

export function prefetchYouTubeStreams(items) {
  // Précharge les 3 premiers résultats pour une lecture quasi instantanée
  (items || []).slice(0, 3).forEach((it) => {
    if (it && it.id && !cacheRead(it.id)) {
      getYouTubeStreamUrls(it.id).catch(() => {});
    }
  });
}

// Précharge les streams des `n` premiers morceaux YouTube d'une liste
// (file d'attente ou playlist) pour une lecture quasi instantanée.
// Préchargement RÉEL des prochains morceaux : outre la résolution des URLs de
// flux, on télécharge les octets audio via des éléments <audio> cachés
// (preload="auto") — la lecture démarre ainsi instantanément quand le
// morceau est sélectionné (le cache HTTP du navigateur sert le flux).
const preloadAudios = new Set();
const preloadFetched = new Set();
function preloadUrl(url) {
  if (Platform.OS !== "web" || typeof window === "undefined" || !url) return;
  try {
    // Warm HTTP par fetch (no-cors) : ce téléchargement continue même quand le
    // navigateur throttle les éléments <audio> en arrière-plan (appli mobile
    // en background) — la WebView de l'APK n'étant jamais suspendue.
    if (!preloadFetched.has(url)) {
      preloadFetched.add(url);
      if (preloadFetched.size > 24) preloadFetched.delete(preloadFetched.values().next().value);
      fetch(url, { mode: "no-cors", cache: "force-cache" }).catch(() => {});
    }
    // Warm par élément <audio> (lecture instantanée ensuite)
    for (const a of preloadAudios) if (a.__preloadSrc === url) return;
    const a = new window.Audio();
    a.preload = "auto";
    a.__preloadSrc = url;
    preloadAudios.add(a);
    a.src = url;
    a.load();
    // On ne garde que les derniers préchargements (évite de saturer le cache)
    while (preloadAudios.size > 8) {
      const first = preloadAudios.values().next().value;
      try { first.removeAttribute("src"); first.load(); } catch (e) { /* non bloquant : on ignore */ }
      preloadAudios.delete(first);
    }
  } catch (e) { /* non bloquant : on ignore */ }
}

// Marque une URL de flux comme morte : retirée du cache pour ne plus être retentée
export function markStreamUrlBad(videoId, url) {
  try {
    const cur = cacheRead(videoId);
    if (cur && cur.includes(url)) {
      cacheWrite(videoId, cur.filter((u) => u !== url));
    }
  } catch (e) { /* non bloquant : on ignore */ }
}
export function prefetchTracks(tracks, n = 3, deep = false) {
  (tracks || []).slice(0, n).forEach((t) => {
    if (!t) return;
    const vid =
      t.youtubeId ||
      (typeof t.id === "string" && t.id.startsWith("yt-") ? t.id.slice(3) : null);
    if (vid) {
      const cached = cacheRead(vid);
      if (cached && cached.length) {
        // En mode "deep" (arrière-plan / écran éteint) on warm TOUTES les URLs
        // du cache, pas seulement la première : la lecture du morceau suivant
        // démarre ainsi même si la première URL est morte.
        if (deep) cached.slice(0, 3).forEach((u) => preloadUrl(u));
        else preloadUrl(cached[0]);
        return;
      }
      // Pas de cache : en mode deep on force la re-résolution (ignore le cache
      // interne) pour remplir le cache même si une tentative précédente a échoué.
      getYouTubeStreamUrls(vid, deep)
        .then((urls) => {
          if (urls && urls.length) {
            if (deep) urls.slice(0, 3).forEach((u) => preloadUrl(u));
            else preloadUrl(urls[0]);
          }
        })
        .catch(() => {});
    } else if (t.url) {
      // Morceau importé (URL directe) : préchargé tel quel
      preloadUrl(t.url);
    }
  });
}

// Préchargement agressif spécial arrière-plan : résout (si besoin) et warm les
// n prochains morceaux, en forçant la re-résolution quand le cache est vide.
export function prefetchTracksBackground(tracks, n = 5) {
  prefetchTracks(tracks, n, true);
}

// --- Filtre "contenu musical" -------------------------------------------------
// Mots-clés typiques des vidéos NON musicales (tutoriels, gaming, vlogs…)
const NON_MUSIC_RE = /\b(tutoriel|tuto|utorial|gameplay|let'?s play|walkthrough|speedrun|vlog|podcast|interview|reaction|unboxing|asmr|prank|shorts?|news|documentaire|minecraft|fortnite|roblox|call of duty|valorant|league of legends|gta|among us|speedrun|tier ?list|rant|drama|розыгрыш|how to|comment (faire|to)\b|film complet|movie|série|épisode|episode|crack|télécharger|download|gratuit|free\b|4k|unboxing|test\b|review|réagis|analyse)\b/i;

function isLikelyMusic(it, query) {
  const title = (it.title || "").toLowerCase();
  const channel = (it.author || "").toLowerCase();
  if (NON_MUSIC_RE.test(title) || NON_MUSIC_RE.test(channel)) return false;
  const len = it.lengthSeconds || 0;
  const isMix = /album|mixtape|mix|concert|live|session|playlist|compilation|dj set/.test(title);
  // Les vidéos trop courtes (<45 s) ou trop longues (>30 min, hors mix/album)
  if (len && !isMix && (len < 45 || len > 1800)) return false;
  // Si la requête contient un nom propre (artiste), il doit apparaître dans
  // le titre ou la chaîne, sinon c'est probablement hors sujet.
  if (query) {
    const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
    const hit = words.some((w) => title.includes(w) || channel.includes(w));
    if (words.length && !hit && !isMix) return false;
  }
  return true;
}

// Flags "non musical" envoyés par les utilisateurs (Firestore + cache local).
// On bloque le lien (videoId) ET l'auteur (chaîne) : plus jamais proposés.
let flagsCache = null; // { ids: Set, channels: Set }
function normChannel(c) {
  return (c || "").trim().toLowerCase().replace(/\s+/g, " ");
}
function flagsLocal() {
  try {
    const f = JSON.parse(window.localStorage.getItem("ustifyFlags") || "{}");
    return {
      ids: new Set(f.ids || []),
      channels: new Set(f.channels || []),
    };
  } catch (e) {
    return { ids: new Set(), channels: new Set() };
  }
}
export async function getFlags() {
  if (flagsCache) return flagsCache;
  const f = flagsLocal();
  if (configured && db && auth?.currentUser) {
    try {
      const snap = await getDocs(collection(db, "flags"));
      snap.docs.forEach((d) => {
        f.ids.add(d.id);
        const c = d.data().channel;
        if (c) f.channels.add(normChannel(c));
      });
    } catch (e) { /* non bloquant : on ignore */ }
  }
  flagsCache = f;
  return f;
}
// --- Rafraîchissement auto de la recherche après suppression de contenu ------
const refreshListeners = new Set();
export function onSearchRefresh(fn) {
  refreshListeners.add(fn);
  return () => refreshListeners.delete(fn);
}
export function triggerSearchRefresh() {
  refreshListeners.forEach((fn) => {
    try {
      fn();
    } catch (e) { /* non bloquant : on ignore */ }
  });
}

export async function flagNonMusic(videoId, title, channel) {
  const f = await getFlags();
  f.ids.add(videoId);
  if (channel) f.channels.add(normChannel(channel));
  flagsCache = f;
  try {
    window.localStorage.setItem(
      "ustifyFlags",
      JSON.stringify({ ids: [...f.ids], channels: [...f.channels] })
    );
  } catch (e) { /* non bloquant : on ignore */ }
  if (configured && db && auth?.currentUser) {
    try {
      await setDoc(doc(db, "flags", videoId), {
        videoId,
        title: title || "",
        channel: channel || "",
        userId: auth.currentUser.uid,
        at: serverTimestamp(),
      });
    } catch (e) { /* non bloquant : on ignore */ }
  }
  // La recherche se refait automatiquement pour retirer le contenu supprimé
  triggerSearchRefresh();
}

// Supprime un ARTISTE (chaîne) des résultats : il est flagué comme chaîne
// masquée, localement + dans Firestore, et ne réapparaîtra plus.
export async function flagArtist(channel) {
  const c = normChannel(channel);
  if (!c) return;
  const f = await getFlags();
  f.channels.add(c);
  flagsCache = f;
  try {
    window.localStorage.setItem(
      "ustifyFlags",
      JSON.stringify({ ids: [...f.ids], channels: [...f.channels] })
    );
  } catch (e) { /* non bloquant : on ignore */ }
  if (configured && db && auth?.currentUser) {
    try {
      await setDoc(
        doc(db, "flags", "artist_" + c.replace(/[^a-z0-9]+/g, "_").slice(0, 80)),
        {
          videoId: "artist_" + c,
          title: "",
          channel,
          userId: auth.currentUser.uid,
          at: serverTimestamp(),
        }
      );
    } catch (e) { /* non bloquant : on ignore */ }
  }
  triggerSearchRefresh();
}

function mapInvidious(items, query) {
  const out = [];
  for (const it of items || []) {
    if (it.type !== "video" || !it.videoId) continue;
    if (!isLikelyMusic(it, query)) continue;
    out.push({
      id: it.videoId,
      title: it.title || "",
      channel: it.author || "YouTube",
      cover: `https://i.ytimg.com/vi/${it.videoId}/hqdefault.jpg`,
      lengthSeconds: it.lengthSeconds || 0,
    });
    if (out.length >= 15) break;
  }
  return out;
}

// --- Cobalt (résolveur indépendant, dernier recours) ------------------------
// API publique POST /api/json renvoyant une URL de tunnel audio.
const COBALT_HOSTS = [
  "https://api.cobalt.tools",
  "https://cobalt.api.kwiatekmiki.com",
  "https://cobalt-backend.canine.tools",
  "https://co.wukko.me",
  "https://cobalt.musicavis.ca",
];
export async function cobaltUrls(videoId) {
  const body = JSON.stringify({
    url: "https://www.youtube.com/watch?v=" + videoId,
    downloadMode: "audio",
    filenameStyle: "basic",
  });
  const opts = {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body,
  };
  const read = async (res) => {
    if (!res.ok) throw new Error("http " + res.status);
    const d = await res.json();
    if (d && (d.status === "stream" || d.status === "tunnel" || d.status === "redirect") && d.url)
      return [d.url];
    throw new Error("cobalt: " + (d && (d.status || (d.text && d.text.code))));
  };
  // 1) POST direct (la plupart des instances cobalt autorisent CORS)
  const direct = await Promise.allSettled(
    COBALT_HOSTS.map((h) => fetchT(`${h}/api/json`, opts, 6000).then(read))
  );
  const ok = direct.find((r) => r.status === "fulfilled" && r.value && r.value.length);
  if (ok) return ok.value;
  // 2) POST relayé via les proxys CORS actifs
  const viaProxy = await Promise.allSettled(
    activeProxies()
      .slice(0, 3)
      .flatMap((p) =>
        COBALT_HOSTS.slice(0, 3).map((h) => proxyFetch(p, `${h}/api/json`, opts, 8000).then(read))
      )
  );
  const ok2 = viaProxy.find((r) => r.status === "fulfilled" && r.value && r.value.length);
  return ok2 ? ok2.value : [];
}

export async function getYouTubeStreamUrls(videoId, force) {
  const cached = force ? null : cacheRead(videoId);
  if (cached) return cached;
  const hosts = await invidiousHosts();
  // SONDAGE EN PARALLÈLE de tous les hôtes (5 s max chacun) : on prend le
  // premier qui répond. Un hôte qui pend ne bloque plus jamais la lecture.
  const tryHost = async (h) => {
    const res = await fetchT(`${h}/api/v1/videos/${videoId}`, null, 4000);
    if (!res.ok) throw new Error("http " + res.status);
    const d = await res.json();
    const audio = (d.adaptiveFormats || []).filter(
      (f) => f.type && f.type.startsWith("audio") && f.url
    );
    const pick =
      audio.find((f) => f.itag === "140") ||
      audio.find((f) => f.itag === "251") ||
      audio[audio.length - 1];
    const urls = [
      `${h}/latest_version?id=${videoId}&itag=140&local=true`,
      `${h}/latest_version?id=${videoId}&itag=251&local=true`,
    ];
    if (pick) urls.push(pick.url);
    // Secours multi-fournisseurs : proxys des autres hôtes, pour que la
    // lecture démarre même si le média bloque sur le premier.
    hosts
      .filter((o) => o !== h)
      .slice(0, 3)
      .forEach((o) => {
        urls.push(`${o}/latest_version?id=${videoId}&itag=140&local=true`);
        urls.push(`${o}/latest_version?id=${videoId}&itag=251&local=true`);
      });
    setGoodHost(h);
    return urls;
  };
  // Flux Piped (googlevideo direct) : source supplémentaire, sonde en parallèle
  const tryPiped = async (h) => {
    const res = await fetchT(`${h}/streams/${videoId}`, null, 5000);
    if (!res.ok) throw new Error("http " + res.status);
    const d = await res.json();
    const auds = (d.audioStreams || []).filter((a) => a.url);
    const pick =
      auds.find((a) => a.itag === "140" || a.format === "M4A") || auds[0];
    if (!pick) throw new Error("pas de flux");
    return [pick.url];
  };
  const piped = await pipedHosts();
  // Le scraping de la page watch, les proxys CORS, cobalt ET l'API Innertube
  // "player" de YouTube tournent EN PARALLÈLE
  const scrapeP = scrapeWatchStreams(videoId).catch(() => []);
  const proxiedP = proxiedStreamUrls(videoId).catch(() => []);
  const cobaltP = cobaltUrls(videoId).catch(() => []);
  const innertubeP = streamsViaInnertubePlayer(videoId).catch(() => []);
  const invAll = Promise.allSettled(
    hosts.slice(0, 12).map((h) =>
      tryHost(h).catch((e) => {
        markBadHost(h);
        throw e;
      })
    )
  );
  const pipAll = Promise.allSettled(piped.slice(0, 8).map((h) => tryPiped(h).catch(() => { throw new Error("piped ko"); })));
  // Sources lentes (scraping, proxys, cobalt) : on les laisse tourner en fond
  // pour enrichir le cache, mais on n'attend PAS dessus si les rapides répondent.
  const slowAll = Promise.all([scrapeP, proxiedP, cobaltP]);
  // Source rapide indépendante : API Innertube player
  const [invResults, pipResults, innertube] = await Promise.all([invAll, pipAll, innertubeP]);
  const ok = invResults.find((r) => r.status === "fulfilled");
  const okPip = pipResults.find((r) => r.status === "fulfilled");
  const urls = [];
  if (ok) urls.push(...ok.value);
  else
    urls.push(
      ...hosts.slice(0, 10).flatMap((h) => [
        `${h}/latest_version?id=${videoId}&itag=140&local=true`,
        `${h}/latest_version?id=${videoId}&itag=251&local=true`,
      ])
    );
  if (okPip) urls.push(...okPip.value);
  // Flux googlevideo directs obtenus via l'API Innertube player (source
  // indépendante d'Invidious/Piped : résiste à leur panne totale)
  if (innertube && innertube.length) urls.push(...innertube.slice(0, 4));
  if (urls.length) {
    // Assez de sources rapides : on rend tout de suite. Les sources lentes
    // continuent en arrière-plan et enrichissent le cache si elles trouvent mieux.
    cacheWrite(videoId, urls);
    slowAll
      .then(([scraped, proxied, cobalt]) => {
        const extra = [
          ...(scraped || []),
          ...(proxied || []),
          ...(cobalt || []),
        ];
        if (extra.length) {
          const cur = cacheRead(videoId) || [];
          cacheWrite(videoId, [...cur, ...extra.filter((u) => !cur.includes(u))]);
        }
      })
      .catch(() => {});
    return urls;
  }
  // Aucune source rapide : on attend les lentes (dernier recours)
  const [scraped, proxied, cobalt] = await slowAll;
  if (scraped && scraped.length) urls.push(...scraped);
  if (proxied && proxied.length) urls.push(...proxied);
  if (cobalt && cobalt.length) urls.push(...cobalt);
  cacheWrite(videoId, urls);
  return urls;
}

// Résout avec le premier résultat NON VIDE de la liste de promesses :
// on n'attend plus que tous les hôtes/sources aient répondu (fini ou en
// timeout) — la recherche rend dès que UNE source marche.
function firstNonEmpty(promises) {
  return new Promise((resolve) => {
    let pending = promises.length;
    let done = false;
    const finish = (v) => {
      if (!done) {
        done = true;
        resolve(v);
      }
    };
    if (!pending) return finish([]);
    promises.forEach((p) =>
      p
        .then((r) => {
          if (!done && r && r.length) finish(r);
          else if (--pending === 0) finish([]);
        })
        .catch(() => {
          if (--pending === 0) finish([]);
        })
    );
  });
}

async function searchViaInvidious(q) {
  const hosts = await invidiousHosts();
  // Sondage en parallèle : premier hôte qui renvoie des résultats gagne,
  // sans attendre les autres (qui peuvent pendre jusqu'à leur timeout).
  const tryHost = async (h) => {
    const res = await fetchT(
      `${h}/api/v1/search?q=${encodeURIComponent(q)}&type=video`,
      null,
      4000
    );
    if (!res.ok) throw new Error("http " + res.status);
    const results = mapInvidious(await res.json(), q);
    if (!results.length) throw new Error("vide");
    setGoodHost(h);
    return results;
  };
  return firstNonEmpty(
    hosts.slice(0, 12).map((h) =>
      tryHost(h).catch((e) => {
        markBadHost(h);
        throw e;
      })
    )
  );
}

// Recherche via les instances Piped (secours si Invidious ne répond pas)
async function searchViaPiped(q) {
  const hosts = await pipedHosts();
  const tryHost = async (h) => {
    const res = await fetchT(
      `${h}/search?q=${encodeURIComponent(q)}&filter=videos`,
      null,
      6000
    );
    if (!res.ok) throw new Error("http " + res.status);
    const items = await res.json();
    const out = (items || [])
      .filter((it) => it.url && it.url.includes("watch?v="))
      .map((it) => {
        const id = it.url.split("v=")[1].split("&")[0];
        return {
          id,
          title: it.title || "",
          channel: it.uploaderName || "YouTube",
          cover: it.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
          lengthSeconds: it.duration || 0,
        };
      })
      .filter((x) => x.id && isLikelyMusic(x, q));
    if (!out.length) throw new Error("vide");
    return out.slice(0, 15);
  };
  return firstNonEmpty(
    hosts.slice(0, 10).map((h) => tryHost(h).catch(() => { throw new Error("ko"); }))
  );
}

// Recherche via proxys CORS qui enveloppent l'API Invidious/Piped :
// indispensable quand le réseau mobile bloque l'accès direct aux instances
// (DNS filtré, CORS, etc.). On tente plusieurs hôtes à travers chaque proxy.
async function searchViaProxiedApis(q) {
  const inv = (await invidiousHosts()).slice(0, 5);
  const piped = (await pipedHosts()).slice(0, 5);
  const targets = [
    ...inv.map((h) => `${h}/api/v1/search?q=${encodeURIComponent(q)}&type=video`),
    ...piped.map((h) => `${h}/search?q=${encodeURIComponent(q)}&filter=videos`),
  ];
  const attempts = [];
  for (const proxy of activeProxies()) {
    for (const t of targets) {
      attempts.push(
        (async () => {
          const res = await proxyFetch(proxy, t, null, 9000);
          if (!res.ok) throw new Error("http " + res.status);
          const data = await res.json();
          if (!Array.isArray(data) || !data.length) throw new Error("vide");
          if (data[0].videoId) return mapInvidious(data, q);
          const out = (data || [])
            .filter((it) => it.url && it.url.includes("watch?v="))
            .map((it) => {
              const id = it.url.split("v=")[1].split("&")[0];
              return {
                id,
                title: it.title || "",
                channel: it.uploaderName || "YouTube",
                cover: it.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
                lengthSeconds: it.duration || 0,
              };
            })
            .filter((x) => x.id && isLikelyMusic(x, q));
          if (!out.length) throw new Error("vide");
          return out.slice(0, 15);
        })().catch(() => null)
      );
    }
  }
  return firstNonEmpty(attempts);
}

// Flux via proxys CORS : sonde l'API Invidious à travers chaque proxy et
// ajoute aussi les URLs média proxifiées (dernier recours si le réseau
// bloque googlevideo ou les instances directes).
async function proxiedStreamUrls(videoId) {
  const hosts = (await invidiousHosts()).slice(0, 4);
  const out = [];
  const seen = new Set();
  const push = (u) => {
    if (u && !seen.has(u)) { seen.add(u); out.push(u); }
  };
  const attempts = [];
  for (const proxy of activeProxies()) {
    for (const h of hosts) {
      // URL média proxifiée (fonctionne même si l'hôte est injoignable en direct)
      push(proxy(`${h}/latest_version?id=${videoId}&itag=140&local=true`));
      push(proxy(`${h}/latest_version?id=${videoId}&itag=251&local=true`));
      attempts.push(
        (async () => {
          const res = await proxyFetch(
            proxy,
            `${h}/api/v1/videos/${videoId}`,
            null,
            9000
          );
          if (!res.ok) throw new Error("http " + res.status);
          const d = await res.json();
          (d.adaptiveFormats || [])
            .filter((f) => f.type && f.type.startsWith("audio") && f.url)
            .forEach((f) => push(f.url));
        })().catch(() => {})
      );
    }
  }
  await Promise.all(attempts);
  return out;
}

// --- Secours ultime : r.jina.ai (proxy lecteur, CORS *) ---------------------
// Indépendant des instances Invidious/Piped : utile dans une WebView mobile
// où le réseau bloque l'accès direct à ces hôtes.
const jina = (u) => `https://r.jina.ai/${u}`;

async function searchViaJinaApi(q) {
  const hosts = (await invidiousHosts()).slice(0, 3);
  const attempts = hosts.map((h) =>
    (async () => {
      const res = await fetchT(
        jina(`${h}/api/v1/search?q=${encodeURIComponent(q)}&type=video`),
        null,
        12000
      );
      if (!res.ok) throw new Error("http " + res.status);
      const data = JSON.parse(await res.text());
      if (!Array.isArray(data) || !data.length) throw new Error("vide");
      return mapInvidious(data, q);
    })().catch(() => null)
  );
  return firstNonEmpty(attempts);
}

// Page de résultats YouTube lue via r.jina.ai (markdown) : on y extrait les
// liens /watch?v= avec leurs titres.
async function searchViaJinaPage(q) {
  try {
    const res = await fetchT(
      jina(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`),
      null,
      15000
    );
    if (!res.ok) return [];
    const md = await res.text();
    const out = [];
    const seen = new Set();
    const linkRe = /\[([^\]\n]{3,150})\]\((?:https?:\/\/)?(?:www\.)?youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})/g;
    let m;
    while ((m = linkRe.exec(md)) && out.length < 15) {
      if (!seen.has(m[2])) {
        seen.add(m[2]);
        out.push({
          id: m[2],
          title: m[1],
          channel: "YouTube",
          cover: `https://i.ytimg.com/vi/${m[2]}/hqdefault.jpg`,
        });
      }
    }
    if (!out.length) {
      const idRe = /\/watch\?v=([A-Za-z0-9_-]{11})/g;
      while ((m = idRe.exec(md)) && out.length < 15) {
        if (!seen.has(m[1])) {
          seen.add(m[1]);
          out.push({
            id: m[1],
            title: m[1],
            channel: "YouTube",
            cover: `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg`,
          });
        }
      }
    }
    return out;
  } catch (e) {
    return [];
  }
}

// Repli : page de résultats YouTube via proxys CORS, en extrayant les
// videoRenderer du JSON ytInitialData embarqué dans le HTML.
// Proxys CORS : tous essayés, mais ceux qui renvoient 401 ou échouent en CORS
// sont blacklistés 24 h automatiquement (voir badProxies/markBadProxy) pour
// ne plus générer d'erreurs répétées.
const CORS_PROXIES = [
  (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
  (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`,
  (u) => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
  (u) => `https://api.cors.lol/?url=${encodeURIComponent(u)}`,
  (u) => `https://cors.eu.org/${encodeURIComponent(u)}`,
  (u) => `https://api.allorigins.win/get?url=${encodeURIComponent(u)}`,
];

const BAD_PROXY_KEY = "ustifyBadProxies";
function badProxies() {
  try {
    const o = JSON.parse(window.localStorage.getItem(BAD_PROXY_KEY) || "{}");
    return new Set(Object.keys(o).filter((k) => Date.now() - o[k] < 24 * 60 * 60 * 1000));
  } catch (e) { /* localStorage indisponible */ return new Set(); }
}
function markBadProxy(proxyFn) {
  try {
    const host = new URL(proxyFn("https://x")).host;
    const o = JSON.parse(window.localStorage.getItem(BAD_PROXY_KEY) || "{}");
    o[host] = Date.now();
    window.localStorage.setItem(BAD_PROXY_KEY, JSON.stringify(o));
  } catch (e) { /* ignore */ }
}
// Proxys actifs (non blacklistés), les sains d'abord
// ---- Classement des proxys (benchmark) ----
// Le benchmark (25 requêtes identiques par proxy) mesure taux de succès et
// latence ; le résultat est persisté et sert à ordonner les proxys :
// meilleur taux de succès d'abord, puis latence croissante.
const PROXY_RANK_KEY = "ustifyProxyRank";
export function getProxyRank() {
  try { return JSON.parse(window.localStorage.getItem(PROXY_RANK_KEY) || "{}"); } catch (e) { return {}; }
}
export function saveProxyRank(rank) {
  try { window.localStorage.setItem(PROXY_RANK_KEY, JSON.stringify(rank)); } catch (e) { /* non bloquant : on ignore */ }
}
function proxyHost(p) {
  try { return new URL(p("https://x")).host; } catch (e) { return ""; }
}
// Trie une liste de proxys selon le benchmark persisté (les inconnus à la fin)
export function rankProxies(list) {
  const rank = getProxyRank();
  return [...list].sort((a, b) => {
    const ra = rank[proxyHost(a)];
    const rb = rank[proxyHost(b)];
    const sa = ra ? ra.rate : -1;
    const sb = rb ? rb.rate : -1;
    if (sa !== sb) return sb - sa;
    const ma = ra ? ra.ms : Infinity;
    const mb = rb ? rb.ms : Infinity;
    return ma - mb;
  });
}

// Benchmark : n requêtes IDENTIQUES via chaque proxy (CORS_PROXIES + extra),
// mesure le taux de succès et la latence moyenne, persiste le classement.
export async function benchmarkProxies(n = 25, target, extra = []) {
  const url = target || "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg";
  const seen = new Set();
  const proxies = [];
  for (const p of [...CORS_PROXIES, ...extra]) {
    const h = proxyHost(p);
    if (h && !seen.has(h)) { seen.add(h); proxies.push(p); }
  }
  const rank = {};
  await Promise.all(proxies.map(async (p) => {
    const h = proxyHost(p);
    let ok = 0;
    const times = [];
    for (let i = 0; i < n; i++) {
      const t0 = Date.now();
      try {
        const res = await fetchT(p(url), 8000);
        const buf = await res.arrayBuffer();
        if (res.ok && buf.byteLength > 0) { ok++; times.push(Date.now() - t0); }
      } catch (e) { /* échec comptabilisé via ok/n */ }
    }
    rank[h] = {
      rate: ok / n,
      ms: times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 99999,
      ok, n, at: Date.now(),
    };
  }));
  // Fusion : on conserve le meilleur score connu par proxy
  const merged = { ...getProxyRank() };
  for (const [h, r] of Object.entries(rank)) {
    if (!merged[h] || r.rate > merged[h].rate || (r.rate === merged[h].rate && r.ms < merged[h].ms))
      merged[h] = r;
  }
  saveProxyRank(merged);
  return Object.entries(merged)
    .map(([host, r]) => ({ host, ...r }))
    .sort((a, b) => b.rate - a.rate || a.ms - b.ms);
}

function activeProxies() {
  const bad = badProxies();
  return rankProxies(CORS_PROXIES.filter((p) => {
    try { return !bad.has(new URL(p("https://x")).host); } catch (e) { return false; }
  }));
}
// fetch via proxy en blacklistant le proxy si 401 ou erreur CORS/réseau
async function proxyFetch(proxy, url, opts, ms) {
  try {
    const res = await fetchT(proxy(url), opts, ms);
    if (res.status === 401 || res.status === 403) markBadProxy(proxy);
    return res;
  } catch (e) {
    markBadProxy(proxy); // CORS ou réseau : proxy inutilisable
    throw e;
  }
}

function extractBalancedJson(text, start) {
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function parseYtInitialData(html) {
  const out = [];
  const seen = new Set();
  const m = html.match(/ytInitialData["']?\]?\s*=\s*\{/);
  if (!m) return out;
  const start = m.index + m[0].length - 1;
  const json = extractBalancedJson(html, start);
  if (!json) return out;
  let data;
  try {
    data = JSON.parse(json);
  } catch (e) {
    return out;
  }
  const walk = (o) => {
    if (!o || typeof o !== "object") return;
    const v = o.videoRenderer;
    if (v && v.videoId && !seen.has(v.videoId)) {
      seen.add(v.videoId);
      const thumbs = v.thumbnail && v.thumbnail.thumbnails;
      out.push({
        id: v.videoId,
        title: (v.title && v.title.runs ? v.title.runs : []).map((r) => r.text).join(""),
        channel:
          (v.longBylineText && v.longBylineText.runs && v.longBylineText.runs[0] && v.longBylineText.runs[0].text) ||
          (v.ownerText && v.ownerText.runs && v.ownerText.runs[0] && v.ownerText.runs[0].text) ||
          "YouTube",
        cover:
          (thumbs && thumbs.length && thumbs[thumbs.length - 1].url) ||
          `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
      });
    }
    Object.values(o).forEach(walk);
  };
  walk(data);
  return out.slice(0, 15);
}

async function scrapeYouTubeResults(q) {
  const target = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
  for (const proxy of activeProxies()) {
    try {
      const res = await proxyFetch(proxy, target, null, 10000);
      if (!res.ok) continue;
      const html = await res.text();
      const results = parseYtInitialData(html);
      if (results.length) return results;
    } catch (e) { /* non bloquant : on ignore */ }
  }
  return [];
}

// Dernière famille de secours pour les flux : on scrape la page watch YouTube
// via proxys CORS et on extrait les URLs audio (googlevideo) du player response.
async function scrapeWatchStreams(videoId) {
  const target = `https://www.youtube.com/watch?v=${videoId}`;
  const out = [];
  const seen = new Set();
  // Source jina (lecteur server-side) : regex brute sur les URLs googlevideo
  try {
    const res = await fetchT(jina(target), null, 12000);
    if (res.ok) {
      const txt = await res.text();
      const re = /https:\/\/[^\s"']+/g;
      let mm;
      while ((mm = re.exec(txt)) && out.length < 6) {
        if (!mm[0].includes("googlevideo")) continue;
        let u = mm[0].replace(/\u0026/g, "&").replace(/&amp;/g, "&");
        if (!seen.has(u)) { seen.add(u); out.push(u); }
      }
    }
  } catch (e) { /* non bloquant : on ignore */ }
  for (const proxy of activeProxies().slice(0, 2)) {
    try {
      const res = await proxyFetch(proxy, target, null, 9000);
      if (!res.ok) continue;
      const html = await res.text();
      // ytInitialPlayerResponse = { ... "streamingData": { "adaptiveFormats": [...] } }
      const m = html.match(/ytInitialPlayerResponse["']?\]?\s*=\s*\{/);
      if (!m) continue;
      const json = extractBalancedJson(html, m.index + m[0].length - 1);
      if (!json) continue;
      let player;
      try { player = JSON.parse(json); } catch (e) { continue; }
      const walk = (o) => {
        if (!o || typeof o !== "object") return;
        if (Array.isArray(o)) return o.forEach(walk);
        if (o.url && typeof o.url === "string" && o.url.includes("googlevideo") &&
            o.type && o.type.startsWith("audio") && !seen.has(o.url)) {
          seen.add(o.url);
          out.push(o.url);
        }
        Object.values(o).forEach(walk);
      };
      walk(player.streamingData && player.streamingData.adaptiveFormats);
      // Repli : regex brute sur tout le JSON si le walk n'a rien trouvé
      if (!out.length) {
        const re = /"url":"(https:[^"]*googlevideo[^"]*)"/g;
        let mm;
        while ((mm = re.exec(json)) && out.length < 6) {
          const u = mm[1].replace(/\\u0026/g, "&");
          if (!seen.has(u)) { seen.add(u); out.push(u); }
        }
      }
      if (out.length) break;
    } catch (e) { /* non bloquant : on ignore */ }
  }
  return out.slice(0, 6);
}

// Recherche via l'API Innertube officielle de YouTube, à travers les proxys
// qui forwardent le POST : source très fiable car elle touche youtube.com
// directement (indépendante des instances Invidious/Piped).
const POST_PROXIES = [
  (u, body) => ({
    url: `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
    init: { method: "POST", headers: { "Content-Type": "application/json" }, body },
  }),
  (u, body) => ({
    url: `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
    init: { method: "POST", headers: { "Content-Type": "application/json" }, body },
  }),
  (u, body) => ({
    url: `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`,
    init: { method: "POST", headers: { "Content-Type": "application/json" }, body },
  }),
  (u, body) => ({
    url: `https://test.cors.workers.dev/?${encodeURIComponent(u)}`,
    init: { method: "POST", headers: { "Content-Type": "application/json" }, body },
  }),
];

// --- Résolution de flux via l'API Innertube "player" de YouTube ----------------
// Appel direct (bloqué en CORS navigateur) mais relayé via les proxys POST :
// plusieurs clients YouTube essayés, le 1er qui renvoie des URLs audio gagnantes.
// Les clients ANDROID/iOS renvoient des URLs googlevideo directement lisibles.
const INNERTUBE_CLIENTS = [
  { clientName: "ANDROID", clientVersion: "19.09.37", androidSdkVersion: 30 },
  { clientName: "IOS", clientVersion: "19.09.3", deviceMake: "Apple", deviceModel: "iPhone16,2", osName: "iOS", osVersion: "18.3.1" },
  { clientName: "TVHTML5", clientVersion: "7.20240304.10.00" },
  { clientName: "WEB", clientVersion: "2.20240726.00.00" },
];
async function streamsViaInnertubePlayer(videoId) {
  const endpoint = `https://www.youtube.com/youtubei/v1/player?key=${YT_KEY}`;
  const extract = (data) => {
    if (!data || !data.streamingData) return [];
    const ps = data.playabilityStatus || {};
    if (ps.status && ps.status !== "OK") return [];
    const sd = data.streamingData;
    const fmts = [...(sd.adaptiveFormats || []), ...(sd.formats || [])].filter(
      (f) => f.url && (!f.mimeType || f.mimeType.includes("audio"))
    );
    // itag 140 (m4a 128k) et 251 (opus) en priorité
    fmts.sort((a, b) => {
      const ra = a.itag === "140" || a.itag === "251" ? 0 : 1;
      const rb = b.itag === "140" || b.itag === "251" ? 0 : 1;
      return ra - rb;
    });
    return fmts.map((f) => f.url);
  };
  const attempts = [];
  for (const client of INNERTUBE_CLIENTS) {
    const body = JSON.stringify({
      context: { client: { hl: "fr", gl: "FR", ...client } },
      videoId,
      contentCheckOk: true,
      racyCheckOk: true,
    });
    for (const p of POST_PROXIES) {
      attempts.push(
        (async () => {
          const { url, init } = p(endpoint, body);
          const res = await fetchT(url, init, 9000);
          if (!res.ok) throw new Error("http " + res.status);
          return extract(await res.json());
        })().catch(() => null)
      );
    }
  }
  const r = await firstNonEmpty(attempts);
  return r && r.length ? r : [];
}
async function searchViaInnertube(q) {
  const endpoint = `https://www.youtube.com/youtubei/v1/search?key=${YT_KEY}`;
  const body = JSON.stringify({
    context: { client: { clientName: "WEB", clientVersion: "2.20240726.00.00", hl: "fr", gl: "FR" } },
    query: q,
    params: "EgIQAQ%3D%3D", // filtre vidéos
  });
  const attempts = POST_PROXIES.map((p) =>
    (async () => {
      const { url, init } = p(endpoint, body);
      const res = await fetchT(url, init, 10000);
      if (!res.ok) throw new Error("http " + res.status);
      const data = await res.json();
      return parseYouTubeI(data).filter((r) => isLikelyMusic(r, q)).slice(0, 15);
    })().catch(() => null)
  );
  const r = await firstNonEmpty(attempts);
  if (!r || !r.length) throw new Error("vide");
  return r;
}

// --- Priorité catégorie "Musique" -------------------------------------------
// Lit la VRAIE catégorie YouTube de chaque vidéo via l'API Invidious
// (/api/v1/videos/{id} -> champ "category", ex. "Music") : les résultats
// "Music" passent en premier et les résultats non musicaux sont écartés
// dès qu'il y a assez de musique. Cache local 24 h par videoId.
const CAT_TTL = 24 * 60 * 60 * 1000;
function catRead(id) {
  try {
    const s = JSON.parse(window.localStorage.getItem("ustifyCat") || "{}");
    const e = s[id];
    if (e && Date.now() - e.ts < CAT_TTL) return e.cat;
  } catch (e) { /* non bloquant : on ignore */ }
  return null;
}
function catWrite(id, cat) {
  try {
    const s = JSON.parse(window.localStorage.getItem("ustifyCat") || "{}");
    s[id] = { cat, ts: Date.now() };
    window.localStorage.setItem("ustifyCat", JSON.stringify(s));
  } catch (e) { /* non bloquant : on ignore */ }
}
// Catégorie via la page watch YouTube scrapée через proxys CORS :
// ytInitialPlayerResponse.microformat.playerMicroformat.category ("Music"…)
async function scrapeWatchCategory(videoId) {
  const target = `https://www.youtube.com/watch?v=${videoId}`;
  for (const proxy of CORS_PROXIES) {
    try {
      const res = await fetchT(proxy(target), null, 9000);
      if (!res.ok) continue;
      const html = await res.text();
      const m = html.match(/ytInitialPlayerResponse["']?\]?\s*=\s*\{/);
      if (!m) continue;
      const json = extractBalancedJson(html, m.index + m[0].length - 1);
      if (!json) continue;
      let player;
      try { player = JSON.parse(json); } catch (e) { continue; }
      const cat =
        player.microformat &&
        player.microformat.playerMicroformat &&
        player.microformat.playerMicroformat.category;
      if (cat) return cat;
    } catch (e) { /* non bloquant : on ignore */ }
  }
  return "";
}

async function fetchCategory(videoId, hosts) {
  const cached = catRead(videoId);
  if (cached) return cached;
  for (const h of hosts.slice(0, 2)) {
    try {
      const res = await fetchT(`${h}/api/v1/videos/${videoId}`, null, 3000);
      if (!res.ok) continue;
      const d = await res.json();
      const cat = d.category || d.genre || "";
      if (cat) {
        catWrite(videoId, cat);
        return cat;
      }
    } catch (e) { /* non bloquant : on ignore */ }
  }
  // Repli : catégorie lue dans la page watch YouTube via proxys CORS
  try {
    const cat = await scrapeWatchCategory(videoId);
    if (cat) {
      catWrite(videoId, cat);
      return cat;
    }
  } catch (e) { /* non bloquant : on ignore */ }
  return "";
}
async function prioritizeMusicCategory(results) {
  if (!results || results.length < 2) return results;
  let hosts = [];
  try {
    hosts = await invidiousHosts();
  } catch (e) { /* non bloquant : on ignore */ }
  // Plafond global ~2,5 s : le classement par catégorie ne doit JAMAIS
  // bloquer l'affichage des résultats (les catégories manquantes restent
  // "neutres" et l'ordre d'origine est conservé).
  const cats = await Promise.race([
    Promise.all(results.slice(0, 15).map((r) => fetchCategory(r.id, hosts))),
    new Promise((res) =>
      setTimeout(() => res(results.map(() => "")), 2500)
    ),
  ]);
  const music = [];
  const neutral = [];
  const other = [];
  results.forEach((r, i) => {
    const c = (cats[i] || "").toLowerCase();
    if (c === "music") music.push(r);
    else if (!c || c === "entertainment") neutral.push(r);
    else other.push(r);
  });
  // Assez de vrais résultats musicaux : on écarte les faux résultats.
  if (music.length >= 4) return [...music, ...neutral].slice(0, 15);
  return [...music, ...neutral, ...other].slice(0, 15);
}

// Hooks debug (aussi utiles à la coquille native pour tester les sources)
if (typeof window !== "undefined") {
  window.__ustifySearch = (q) => searchYouTube(q);
  window.__ustifyStreams = (id, force) => getYouTubeStreamUrls(id, force);
  window.__ustifyBenchmarkProxies = (n, target, extra) => benchmarkProxies(n, target, extra || []);
  window.__ustifyProxyRank = () => getProxyRank();
  window.__ustifyArtistTracks = (a, cid) => searchArtistTracks(a, cid);
  window.__ustifyFindChannel = (a) => findArtistChannel(a);
}

// --- Page artiste : UNIQUEMENT le contenu de la chaîne officielle de l'artiste ---
// (pas les autres comptes qui portent le même nom)
function normChannelName(s) {
  return (s || "")
    .toLowerCase()
    .replace(/[^a-z0-9àâäéèêëîïôöùûüç]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Recherche de la chaîne de l'artiste via Innertube (filtre type=channel)
async function searchChannelViaInnertube(q) {
  const endpoint = `https://www.youtube.com/youtubei/v1/search?key=${YT_KEY}`;
  const body = JSON.stringify({
    context: { client: { clientName: "WEB", clientVersion: "2.20240726.00.00", hl: "fr", gl: "FR" } },
    query: q,
    params: "EgIQAg%3D%3D", // filtre chaînes
  });
  const attempts = POST_PROXIES.map((p) =>
    (async () => {
      const { url, init } = p(endpoint, body);
      const res = await fetchT(url, init, 10000);
      if (!res.ok) throw new Error("http " + res.status);
      const data = await res.json();
      const out = [];
      const seen = new Set();
      const walk = (o) => {
        if (!o || typeof o !== "object") return;
        const c = o.channelRenderer || o.gridChannelRenderer;
        if (c && c.channelId && !seen.has(c.channelId)) {
          seen.add(c.channelId);
          const t = c.title || {};
          out.push({
            channelId: c.channelId,
            name: t.simpleText || (t.runs || []).map((r) => r.text).join(""),
          });
        }
        Object.values(o).forEach(walk);
      };
      walk(data);
      return out;
    })().catch(() => null)
  );
  return (await firstNonEmpty(attempts)) || [];
}

// Recherche de chaînes via Invidious (type=channel)
async function searchChannelViaInvidious(q) {
  const hosts = await invidiousHosts();
  const attempts = hosts.slice(0, 6).map((h) =>
    (async () => {
      const res = await fetchT(
        `${h}/api/v1/search?q=${encodeURIComponent(q)}&type=channel`,
        null,
        6000
      );
      if (!res.ok) throw new Error("http " + res.status);
      const arr = await res.json();
      return (arr || [])
        .filter((x) => x.type === "channel" && x.authorId)
        .map((c) => ({ channelId: c.authorId, name: c.author || "" }));
    })().catch(() => null)
  );
  return (await firstNonEmpty(attempts)) || [];
}

// Trouve la chaîne officielle d'un artiste (correspondance de nom exacte d'abord)
export async function findArtistChannel(artist) {
  const target = normChannelName(artist);
  let channels = [];
  try { channels = await searchChannelViaInnertube(artist); } catch (e) { /* non bloquant : on ignore */ }
  if (!channels.length) {
    try { channels = await searchChannelViaInvidious(artist); } catch (e) { /* non bloquant : on ignore */ }
  }
  if (!channels.length) return null;
  return (
    channels.find((c) => normChannelName(c.name) === target) ||
    channels.find(
      (c) =>
        normChannelName(c.name).includes(target) ||
        target.includes(normChannelName(c.name))
    ) ||
    channels[0]
  );
}

// Vidéos UNIQUEMENT de la chaîne (Invidious /api/v1/channels/{ucid}/videos)
export async function getChannelTracks(channelId, max = 40) {
  if (!channelId) return [];
  const hosts = await invidiousHosts();
  const attempts = hosts.slice(0, 8).map((h) =>
    (async () => {
      const res = await fetchT(
        `${h}/api/v1/channels/${channelId}/videos?sort_by=newest&page=1`,
        null,
        6000
      );
      if (!res.ok) throw new Error("http " + res.status);
      const arr = await res.json();
      return (arr || [])
        .filter((v) => v.videoId)
        .map((v) => ({
          id: v.videoId,
          title: v.title,
          channel: v.author || "",
          channelId: v.authorId || channelId,
          cover:
            (v.videoThumbnails || []).find((t) => t.quality === "medium")?.url ||
            `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
          lengthSeconds: v.lengthSeconds || 0,
        }));
    })().catch(() => null)
  );
  const r = await firstNonEmpty(attempts);
  return (r || []).slice(0, max);
}

// Contenu de la page artiste : chaîne officielle uniquement.
// Repli si la chaîne est introuvable : résultats dont le nom de chaîne
// correspond exactement à l'artiste (les chaînes "… - Topic" officielles
// sont acceptées), jamais les autres comptes du même nom.
export async function searchArtistTracks(artist, channelId) {
  let cid = channelId || null;
  if (!cid) {
    try {
      const ch = await findArtistChannel(artist);
      if (ch) cid = ch.channelId;
    } catch (e) { /* non bloquant : on ignore */ }
  }
  let vids = [];
  if (cid) {
    try {
      vids = await getChannelTracks(cid, 40);
    } catch (e) { /* non bloquant : on ignore */ }
  }
  // Chaîne trop peu fournie : on complète avec les résultats dont le nom de
  // chaîne correspond exactement à l'artiste (chaînes "… - Topic" admises)
  if (vids.length < 10) {
    try {
      const r = await searchYouTube(artist);
      const t = normChannelName(artist);
      const extra = r.filter((v) => {
        const c = normChannelName(v.channel).replace(/ topic$/, "");
        return c === t;
      });
      const seen = new Set(vids.map((v) => v.id));
      for (const v of extra) if (!seen.has(v.id)) vids.push(v);
    } catch (e) { /* non bloquant : on ignore */ }
  }
  return vids;
}

export async function searchYouTube(query) {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  let results = [];
  let fromCache = false;
  // Clé encodée : une recherche contenant « / » ne doit pas casser le
  // chemin du document Firestore (searchCache/<clé>) ni la clé localStorage.
  const cacheKey = encodeURIComponent(q);
  // Cache local (30 min) d'abord : une recherche déjà faite rend instantanément
  try {
    const ls = JSON.parse(window.localStorage.getItem("ustifySearchLS") || "{}");
    const e = ls[cacheKey];
    if (e && Array.isArray(e.results) && e.results.length && Date.now() - e.ts < 30 * 60 * 1000) {
      results = e.results.map((r) => ({ id: r.videoId, ...r }));
      fromCache = true;
    }
  } catch (e) { /* non bloquant : on ignore */ }
  if (!fromCache && configured && db) {
    try {
      const snap = await getDoc(doc(db, "searchCache", cacheKey));
      const d = snap.exists() ? snap.data() : null;
      // Le cache Firestore expire aussi (24 h) : on ne ressort jamais un vieux résultat
      const ts = d && d.updatedAt && d.updatedAt.toMillis ? d.updatedAt.toMillis() : 0;
      if (d && d.results && (!ts || Date.now() - ts < 24 * 60 * 60 * 1000)) {
        results = d.results.map((r) => ({ id: r.videoId, ...r }));
        fromCache = true;
      }
    } catch (e) { /* non bloquant : on ignore */ }
  }

  if (!fromCache && config.searchFunctionUrl) {
    try {
      const res = await fetchT(
        `${config.searchFunctionUrl}?q=${encodeURIComponent(query.trim())}`,
        null,
        8000
      );
      if (res.ok) results = await res.json();
    } catch (e) { /* non bloquant : on ignore */ }
  }
  if (!results.length && Platform.OS === "web") {
    // Navigateur : toutes les sources sont sondées EN PARALLÈLE et la
    // recherche rend dès que la première renvoie des résultats (au lieu
    // d'attendre chaque source à la suite, chacune avec son timeout).
    try {
      const sources = () => [
        searchViaInvidious(query.trim()),
        searchViaPiped(query.trim()),
        searchViaInnertube(query.trim()),
        searchViaProxiedApis(query.trim()),
        searchViaJinaApi(query.trim()),
        searchViaJinaPage(query.trim()),
        scrapeYouTubeResults(query.trim()),
      ];
      results = await firstNonEmpty(sources());
      if (!results.length) {
        // Toutes les sources ont échoué : on retente UNE FOIS après 1,2 s
        await new Promise((r) => setTimeout(r, 1200));
        results = await firstNonEmpty(sources());
      }
    } catch (e) { /* non bloquant : on ignore */ }
  }
  // Sur le web, l'appel direct à youtubei est impossible (CORS) : on ne le
  // tente jamais, pour éviter des erreurs console réseau inutiles.
  if (!results.length && Platform.OS !== "web") {
    try {
      results = await directYouTubeI(query.trim());
    } catch (e) { /* non bloquant : on ignore */ }
  }
  if (!results.length && Platform.OS !== "web") {
    try {
      results = await scrapeYouTubeResults(query.trim());
    } catch (e) { /* non bloquant : on ignore */ }
  }

  // Dès que les résultats bruts arrivent (avant le filtrage catégorie, qui
  // peut prendre quelques secondes), on préchauffe les 3 premiers flux :
  // la lecture démarre ainsi en même temps que l'affichage des résultats.
  if (results.length) {
    try {
      prefetchYouTubeStreams(results);
    } catch (e) { /* non bloquant : on ignore */ }
  }
  if (!fromCache && results.length && Platform.OS === "web") {
    try {
      const ls = JSON.parse(window.localStorage.getItem("ustifySearchLS") || "{}");
      ls[cacheKey] = { ts: Date.now(), results: results.map(({ id, ...r }) => ({ videoId: id, ...r })) };
      const keys = Object.keys(ls);
      if (keys.length > 60) { for (const k of keys.slice(0, keys.length - 60)) delete ls[k]; }
      window.localStorage.setItem("ustifySearchLS", JSON.stringify(ls));
    } catch (e) { /* non bloquant : on ignore */ }
  }
  if (!fromCache && configured && db && results.length) {
    try {
      await setDoc(doc(db, "searchCache", cacheKey), {
        query: q,
        results: results.map(({ id, ...r }) => ({ videoId: id, ...r })),
        updatedAt: serverTimestamp(),
      });
    } catch (e) { /* non bloquant : on ignore */ }
  }
  // Retire les contenus signalés "non musical" : lien (id) ET auteur (chaîne)
  try {
    const f = await getFlags();
    if (f.ids.size || f.channels.size) {
      results = results.filter(
        (r) => !f.ids.has(r.id) && !f.channels.has(normChannelName(r.channel))
      );
    }
  } catch (e) { /* non bloquant : on ignore */ }
  // Classe les résultats de la catégorie YouTube "Musique" en priorité et
  // écarte les faux résultats non musicaux quand il y a assez de musique.
  try {
    results = await prioritizeMusicCategory(results);
  } catch (e) { /* non bloquant : on ignore */ }
  return results;
}

export async function recordPlay(track, manual) {
  // Seuls les morceaux CLIQUÉS par l'utilisateur entrent dans l'historique
  // « Écoutés récemment » (pas les enchaînements automatiques).
  if (!manual) return;
  if (!configured || !db || !auth?.currentUser || !track?.id) return;
  try {
    await setDoc(
      doc(db, "userPlays", `${auth.currentUser.uid}_${track.id}`),
      {
        userId: auth.currentUser.uid,
        trackId: track.id,
        title: track.title,
        artist: track.artist,
        cover: track.cover || null,
        youtubeId: track.youtubeId || null,
        duration: track.duration || 0,
        manual: true,
        count: increment(1),
        lastPlayedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (e) { /* non bloquant : on ignore */ }
}

// Derniers morceaux réellement écoutés par l'utilisateur (plus récents d'abord)
export async function getRecentlyPlayed(max = 12) {
  if (!configured || !db || !auth?.currentUser) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, "userPlays"),
        where("userId", "==", auth.currentUser.uid)
      )
    );
    // Tri côté client (évite d'exiger un index composite where + orderBy)
    const plays = snap.docs.map((d) => d.data());
    plays.sort((a, b) => {
      const ta = a.lastPlayedAt && a.lastPlayedAt.toMillis ? a.lastPlayedAt.toMillis() : 0;
      const tb = b.lastPlayedAt && b.lastPlayedAt.toMillis ? b.lastPlayedAt.toMillis() : 0;
      return tb - ta;
    });
    return plays
      .filter((p) => p.manual === true) // uniquement les morceaux cliqués
      .slice(0, max)
      .map((p) => ({
        id: p.trackId,
        title: p.title,
        artist: p.artist,
        cover: p.cover,
        youtubeId: p.youtubeId,
        duration: p.duration || 0,
      }));
  } catch (e) {
    return [];
  }
}

export async function getFrequentlyPlayed(max = 10) {
  if (!configured || !db || !auth?.currentUser) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, "userPlays"),
        where("userId", "==", auth.currentUser.uid),
        orderBy("count", "desc"),
        limit(max)
      )
    );
    return snap.docs.map((d) => d.data());
  } catch (e) {
    return [];
  }
}

export async function createAccount(email, password, name) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await setDoc(doc(db, "users", cred.user.uid), {
    email,
    displayName: name || email.split("@")[0],
    createdAt: serverTimestamp(),
  });
  return cred.user;
}

export async function signIn(email, password) {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

// Envoie un email de réinitialisation de mot de passe
export async function resetPassword(email) {
  if (!configured || !auth || !email) return false;
  try {
    await sendPasswordResetEmail(auth, email.trim());
    return true;
  } catch (e) {
    return false;
  }
}

export async function logOut() {
  await signOut(auth);
}

function makeShareCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

export async function createPlaylist(name, { shared = false } = {}) {
  if (!configured || !db || !auth?.currentUser) return null;
  const ref = await addDoc(collection(db, "playlists"), {
    userId: auth.currentUser.uid,
    name,
    cover: "https://picsum.photos/seed/" + encodeURIComponent(name) + "/600/600",
    tracks: [],
    trackIds: [],
    shared: !!shared,
    shareCode: shared ? makeShareCode() : null,
    collaboratorIds: [],
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function getUserPlaylists() {
  if (!configured || !db || !auth?.currentUser) return [];
  const snap = await getDocs(
    query(collection(db, "playlists"), where("userId", "==", auth.currentUser.uid))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// Playlists personnelles + playlists partagées rejointes (collaborateur)
export async function getAllPlaylists() {
  if (!configured || !db || !auth?.currentUser) return [];
  const uid = auth.currentUser.uid;
  const [own, shared] = await Promise.all([
    getDocs(query(collection(db, "playlists"), where("userId", "==", uid))),
    getDocs(
      query(collection(db, "playlists"), where("collaboratorIds", "array-contains", uid))
    ),
  ]);
  const map = new Map();
  own.docs.forEach((d) => map.set(d.id, { id: d.id, ...d.data() }));
  shared.docs.forEach((d) => {
    if (!map.has(d.id)) map.set(d.id, { id: d.id, ...d.data(), joined: true });
  });
  return Array.from(map.values());
}

// Rend une playlist partageable et renvoie son code de partage (idempotent)
export async function makePlaylistShared(playlistId, existingCode) {
  if (!configured || !db || !auth?.currentUser || !playlistId) return null;
  const code = existingCode || makeShareCode();
  await updateDoc(doc(db, "playlists", playlistId), {
    shared: true,
    shareCode: code,
  });
  // Index code -> playlist (lisible par tout utilisateur connecté)
  await setDoc(
    doc(db, "shareCodes", code),
    {
      playlistId,
      ownerId: auth.currentUser.uid,
      createdAt: serverTimestamp(),
    },
    { merge: true }
  );
  return code;
}

export async function getPlaylistByShareCode(code) {
  if (!configured || !db || !auth?.currentUser || !code) return null;
  const clean = code.trim().toUpperCase();
  const codeSnap = await getDoc(doc(db, "shareCodes", clean));
  if (!codeSnap.exists()) return null;
  const playlistId = codeSnap.data().playlistId;
  const pSnap = await getDoc(doc(db, "playlists", playlistId));
  if (!pSnap.exists()) return null;
  return { id: pSnap.id, ...pSnap.data() };
}

// Rejoint une playlist partagée via son code : ajoute l'uid courant aux collaborateurs
export async function joinSharedPlaylist(code) {
  if (!configured || !db || !auth?.currentUser || !code) return null;
  const p = await getPlaylistByShareCode(code);
  if (!p) return null;
  const uid = auth.currentUser.uid;
  if (p.userId === uid) return p;
  if (!(p.collaboratorIds || []).includes(uid)) {
    await updateDoc(doc(db, "playlists", p.id), {
      collaboratorIds: arrayUnion(uid),
    });
  }
  return { ...p, collaboratorIds: [...(p.collaboratorIds || []), uid], joined: true };
}

// Pochette du dernier album d'un artiste (API iTunes, triée par date de sortie)
export async function getLatestAlbumCover(artist) {
  if (!artist) return null;
  try {
    const r = await fetchT(
      `https://itunes.apple.com/search?term=${encodeURIComponent(
        artist
      )}&entity=album&limit=50`,
      null,
      8000
    );
    const j = await r.json();
    const token = artist.toLowerCase().split(/\s+/)[0];
    const albums = (j.results || []).filter(
      (a) =>
        a.artworkUrl100 &&
        (!a.artistName || a.artistName.toLowerCase().includes(token))
    );
    albums.sort((a, b) => new Date(b.releaseDate) - new Date(a.releaseDate));
    const a = albums[0] || (j.results || []).find((x) => x.artworkUrl100);
    return a ? a.artworkUrl100.replace("100x100", "600x600") : null;
  } catch (e) {
    return null;
  }
}

export async function saveUserProfile({ name, genres, artists, photoURL }) {
  if (!configured || !db || !auth?.currentUser) return;
  const data = {
    email: auth.currentUser.email || null,
    displayName: name || auth.currentUser.email?.split("@")[0] || "",
    genres: genres || [],
    artists: artists || [],
    onboarded: true,
    updatedAt: serverTimestamp(),
  };
  if (photoURL !== undefined) data.photoURL = photoURL;
  await setDoc(doc(db, "users", auth.currentUser.uid), data, { merge: true });
}

export async function removeTrackFromPlaylist(playlistId, track) {
  if (!configured || !db || !auth?.currentUser || !playlistId || !track?.id) return false;
  try {
    await updateDoc(doc(db, "playlists", playlistId), {
      trackIds: arrayRemove(track.id),
      tracks: arrayRemove({
        id: track.id,
        title: track.title,
        artist: track.artist,
        cover: track.cover,
        youtubeId: track.youtubeId || null,
        downloaded: !!track.downloaded,
      }),
    });
    return true;
  } catch (e) {
    return false;
  }
}

export async function addTrackToPlaylist(playlistId, track) {
  if (!configured || !db || !auth?.currentUser || !playlistId || !track?.id) return false;
  try {
    await updateDoc(doc(db, "playlists", playlistId), {
      tracks: arrayUnion({
        id: track.id,
        title: track.title,
        artist: track.artist,
        cover: track.cover,
        youtubeId: track.youtubeId || null,
        downloaded: !!track.downloaded,
      }),
      trackIds: arrayUnion(track.id),
    });
    return true;
  } catch (e) {
    return false;
  }
}

// ---- Import de musiques : upload Storage + catalogue Firestore partagé ----

// Pochette trouvée sur Internet (iTunes) à partir de l'artiste + titre
// Recherche l'artiste d'un morceau sur Internet (API iTunes) à partir du titre,
// quand les métadonnées du fichier ne contiennent pas d'artiste.

// Recherche les infos complètes d'un morceau sur Internet (iTunes puis
// MusicBrainz + Cover Art Archive en secours) : renvoie { artist, cover }
// pour remplir automatiquement les métadonnées manquantes d'un import.
export async function searchTrackInfo(title) {
  if (!title) return null;
  const clean = title
    .replace(/\.[^.]+$/i, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return null;
  const norm = (s) =>
    (s || "")
      .toLowerCase()
      .replace(/[^a-z0-9àâäéèêëîïôöùûüç]+/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
  const nc = norm(clean);
  // 1) iTunes : meilleur résultat dont le titre ressemble le plus
  try {
    const r = await fetchT(
      `https://itunes.apple.com/search?term=${encodeURIComponent(clean)}&entity=song&limit=10`,
      null,
      8000
    );
    const j = await r.json();
    const results = j.results || [];
    let best = null;
    let bestScore = -1;
    for (const a of results) {
      const nt = norm(a.trackName);
      let score = 0;
      if (nt === nc) score = 100;
      else if (nt.includes(nc) || nc.includes(nt)) score = 50;
      else {
        const wa = nt.split(" ");
        const wb = nc.split(" ");
        const common = wa.filter((w) => w.length > 2 && wb.includes(w)).length;
        score = common * 5;
      }
      if (score > bestScore) {
        bestScore = score;
        best = a;
      }
    }
    if (best && best.artistName) {
      return {
        artist: best.artistName,
        cover: best.artworkUrl100
          ? best.artworkUrl100.replace("100x100", "600x600")
          : null,
        title: best.trackName || null,
      };
    }
  } catch (e) { /* non bloquant : on ignore */ }
  // 2) MusicBrainz (CORS ok) + Cover Art Archive pour l'artiste/la pochette
  try {
    const r = await fetchT(
      `https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(
        'recording:"' + clean + '"'
      )}&fmt=json&limit=5`,
      null,
      8000
    );
    const j = await r.json();
    const rec =
      (j.recordings || []).find((x) => x["artist-credit"] && x["artist-credit"].length) ||
      (j.recordings || [])[0];
    if (rec && rec["artist-credit"] && rec["artist-credit"][0]) {
      const artist = rec["artist-credit"][0].name;
      let cover = null;
      const rel = (rec.releases || []).find((x) => x.id);
      if (rel) {
        cover = `https://coverartarchive.org/release/${rel.id}/front-600`;
      }
      return { artist, cover, title: rec.title || null };
    }
  } catch (e) { /* non bloquant : on ignore */ }
  return null;
}

export async function getArtistFromInternet(title) {
  if (!title) return null;
  try {
    const r = await fetchT(
      `https://itunes.apple.com/search?term=${encodeURIComponent(title)}&entity=song&limit=8`,
      null,
      8000
    );
    const j = await r.json();
    const results = j.results || [];
    if (!results.length) return null;
    // Préfère un résultat dont le titre correspond le mieux à la recherche
    const t = title.toLowerCase();
    const best =
      results.find(
        (a) => (a.trackName || "").toLowerCase().includes(t) || t.includes((a.trackName || "").toLowerCase())
      ) || results[0];
    return best.artistName || null;
  } catch (e) {
    return null;
  }
}

export async function getCoverFromInternet(artist, title) {
  try {
    const q = `${artist || ""} ${title || ""}`.trim();
    const r = await fetchT(
      `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=5`,
      null,
      8000
    );
    const j = await r.json();
    const token = (artist || "").toLowerCase().split(/\s+/)[0];
    const matches = (j.results || []).filter(
      (a) => a.artworkUrl100 && (!token || (a.artistName || "").toLowerCase().includes(token))
    );
    const a = matches[0] || (j.results || []).find((x) => x.artworkUrl100);
    return a ? a.artworkUrl100.replace("100x100", "600x600") : null;
  } catch (e) {
    return null;
  }
}

// ---- Import de musiques : audio en chunks base64 dans Firestore (sous-collection
// chunks, limite 1 Mo/doc), métadonnées dans la collection partagée "tracks".
// Firebase Storage/RTDB n'étant pas disponibles sur le plan gratuit, le binaire
// est découpé en chunks Firestore lisibles par tous les utilisateurs connectés.

const CHUNK = 700000; // caractères base64 par chunk (~525 Ko binaires)

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

// Upload un fichier audio + sa pochette, crée le doc dans la collection partagée "tracks"
export async function uploadTrack({ file, title, artist, coverBlob, coverUrl }) {
  if (!configured || !db || !auth?.currentUser || !file) return null;
  const uid = auth.currentUser.uid;

  // audio -> base64 découpé en chunks
  const dataUrl = await blobToDataUrl(file);
  const b64 = dataUrl.split(",")[1] || "";
  const chunks = [];
  for (let i = 0; i < b64.length; i += CHUNK) chunks.push(b64.slice(i, i + CHUNK));

  // pochette : dataURL si intégrée et raisonnable, sinon URL iTunes
  let cover = coverUrl || null;
  if (!cover && coverBlob && coverBlob.size < 900 * 1024) {
    cover = await blobToDataUrl(coverBlob);
  }
  // Infos manquantes (artiste, pochette) : recherche sur Internet et
  // renseignement direct des métadonnées du morceau importé.
  if ((!artist && title) || !cover) {
    const info = await searchTrackInfo(title || (file.name || "").replace(/\.[^.]+$/, ""));
    if (info) {
      if (!artist && info.artist) artist = info.artist;
      if (!cover && info.cover) cover = info.cover;
    }
  }
  if (!artist && title) artist = await getArtistFromInternet(title);
  if (!cover) cover = await getCoverFromInternet(artist, title);

  const ref = await addDoc(collection(db, "tracks"), {
    title: title || file.name.replace(/\.[^.]+$/, ""),
    artist: artist || "Inconnu",
    cover,
    chunks: chunks.length,
    size: file.size,
    type: "imported",
    uploadedBy: uid,
    createdAt: serverTimestamp(),
  });

  // Écriture des chunks par petits batchs (8 x ~700 Ko < limite de 10 Mo par
  // requête Firestore) avec vérification : si l'écriture échoue, on supprime
  // le document pour ne pas laisser un morceau sans données.
  try {
    for (let i = 0; i < chunks.length; i += 8) {
      const batch = writeBatch(db);
      chunks.slice(i, i + 8).forEach((c, k) => {
        batch.set(doc(db, "tracks", ref.id, "chunks", String(i + k)), { data: c });
      });
      await batch.commit();
    }
    const check = await getDocs(collection(db, "tracks", ref.id, "chunks"));
    if (check.size < chunks.length) throw new Error("chunks incomplets");
  } catch (e) {
    try { await deleteDoc(doc(db, "tracks", ref.id)); } catch (e2) { /* non bloquant : on ignore */ }
    return null;
  }

  return {
    id: ref.id,
    title: title || file.name,
    artist: artist || "Inconnu",
    cover,
    chunks: chunks.length,
    type: "imported",
  };
}

// Met à jour les métadonnées d'un morceau importé (titre, artiste, pochette)
// et propage la modification dans les playlists qui embarquent ce morceau.
export async function updateTrackMeta(trackId, patch) {
  if (!configured || !db || !auth?.currentUser || !trackId || !patch) return false;
  const clean = {};
  if (patch.title) clean.title = patch.title;
  if (patch.artist) clean.artist = patch.artist;
  if (patch.cover) clean.cover = patch.cover;
  if (!Object.keys(clean).length) return false;
  try {
    await updateDoc(doc(db, "tracks", trackId), clean);
    try {
      const plSnap = await getDocs(
        query(
          collection(db, "playlists"),
          where("trackIds", "array-contains", trackId),
          limit(50)
        )
      );
      if (!plSnap.empty) {
        const batch = writeBatch(db);
        plSnap.docs.forEach((d) => {
          const tracks = (d.data().tracks || []).map((t) =>
            t.id === trackId ? { ...t, ...clean } : t
          );
          batch.update(d.ref, { tracks });
        });
        await batch.commit();
      }
    } catch (e) { /* non bloquant : on ignore */ }
    return true;
  } catch (e) {
    return false;
  }
}

// Supprime un morceau importé : chunks, document, et références dans les playlists
// Enrichissement auto des morceaux importés de l'utilisateur courant dont
// l'artiste ("Inconnu") ou la pochette manquent : recherche sur Internet
// (searchTrackInfo) puis mise à jour directe via updateTrackMeta.
export async function enrichMissingTrackInfo() {
  if (!configured || !db || !auth?.currentUser) return 0;
  const uid = auth.currentUser.uid;
  try {
    const snap = await getDocs(collection(db, "tracks"));
    let n = 0;
    for (const d of snap.docs) {
      if (n >= 8) break; // limite par passage pour ne pas surcharger
      const t = d.data() || {};
      if (t.uploadedBy !== uid) continue;
      const missingArtist = !t.artist || t.artist === "Inconnu";
      const missingCover = !t.cover;
      if (!missingArtist && !missingCover) continue;
      const info = await searchTrackInfo(t.title);
      if (!info) continue;
      const patch = {};
      if (missingArtist && info.artist) patch.artist = info.artist;
      if (missingCover && info.cover) patch.cover = info.cover;
      if (Object.keys(patch).length) {
        const ok = await updateTrackMeta(d.id, patch);
        if (ok) n++;
      }
    }
    if (n) triggerSearchRefresh();
    return n;
  } catch (e) {
    return 0;
  }
}

export async function deleteTrack(trackId) {
  if (!configured || !db || !auth?.currentUser || !trackId) return false;
  try {
    // supprime les chunks par lots
    for (let i = 0; i < 40; i++) {
      const snap = await getDocs(
        query(collection(db, "tracks", trackId, "chunks"), limit(400))
      );
      if (snap.empty) break;
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      if (snap.size < 400) break;
    }
    // retire le morceau des playlists qui le contiennent
    try {
      const plSnap = await getDocs(
        query(
          collection(db, "playlists"),
          where("trackIds", "array-contains", trackId),
          limit(50)
        )
      );
      for (const d of plSnap.docs) {
        const data = d.data();
        await updateDoc(d.ref, {
          tracks: (data.tracks || []).filter((t) => t.id !== trackId),
          trackIds: (data.trackIds || []).filter((id) => id !== trackId),
        });
      }
    } catch (e) { /* non bloquant : on ignore */ }
    await deleteDoc(doc(db, "tracks", trackId));
    return true;
  } catch (e) {
    return false;
  }
}

// Reconstitue l'audio importé en blob URL (cache mémoire par id)
const streamUrlCache = new Map();
export async function getImportedStreamUrl(track) {
  if (!track || !track.chunks || !configured || !db || !auth?.currentUser) return null;
  if (track.url) return track.url;
  if (streamUrlCache.has(track.id)) return streamUrlCache.get(track.id);
  try {
    const snap = await getDocs(collection(db, "tracks", track.id, "chunks"));
    const parts = snap.docs
      .sort((a, b) => Number(a.id) - Number(b.id))
      .map((d) => d.data().data || "");
    const b64 = parts.join("");
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
    streamUrlCache.set(track.id, url);
    return url;
  } catch (e) {
    return null;
  }
}

// Toutes les musiques importées (disponibles pour tous les utilisateurs connectés)
export async function getSharedTracks() {
  if (!configured || !db || !auth?.currentUser) return [];
  try {
    const snap = await getDocs(
      query(collection(db, "tracks"), orderBy("createdAt", "desc"), limit(200))
    );
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (e) {
    return [];
  }
}

// Playlist « Titres likés » créée par défaut pour chaque utilisateur
export async function getLikedPlaylist() {
  if (!configured || !db || !auth?.currentUser) return null;
  try {
    const uid = auth.currentUser.uid;
    const snap = await getDocs(
      query(collection(db, "playlists"), where("userId", "==", uid))
    );
    const doc = snap.docs.find((d) => d.data().liked === true);
    return doc ? { id: doc.id, ...doc.data() } : null;
  } catch (e) {
    return null;
  }
}

export async function ensureLikedPlaylist() {
  const existing = await getLikedPlaylist();
  if (existing) return existing;
  if (!configured || !db || !auth?.currentUser) return null;
  try {
    const ref = await addDoc(collection(db, "playlists"), {
      userId: auth.currentUser.uid,
      name: "Titres likés",
      cover: "https://picsum.photos/seed/ustify-liked/600/600",
      tracks: [],
      trackIds: [],
      shared: false,
      shareCode: null,
      collaboratorIds: [],
      liked: true,
      createdAt: serverTimestamp(),
    });
    return { id: ref.id, name: "Titres likés", tracks: [], trackIds: [], liked: true };
  } catch (e) {
    return null;
  }
}

export async function addToLikedPlaylist(track) {
  const p = await ensureLikedPlaylist();
  if (!p || !track) return false;
  return addTrackToPlaylist(p.id, track);
}

export async function removeFromLikedPlaylist(track) {
  const p = await getLikedPlaylist();
  if (!p || !track) return false;
  return removeTrackFromPlaylist(p.id, track);
}

// Recherche de comptes utilisateurs (par nom ou email), autres que soi-même
export async function searchUsers(q) {
  if (!configured || !db || !auth?.currentUser || !q) return [];
  try {
    const snap = await getDocs(query(collection(db, "users"), limit(100)));
    const ql = q.toLowerCase();
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter(
        (u) =>
          u.id !== auth.currentUser.uid &&
          ((u.displayName || "").toLowerCase().includes(ql) ||
            (u.email || "").toLowerCase().includes(ql))
      )
      .slice(0, 8);
  } catch (e) {
    return [];
  }
}

// Playlist automatique : si l'utilisateur n'a aucune playlist mais a importé
// des musiques, on crée automatiquement « Mes importations » avec ses titres.
export async function ensureImportPlaylist() {
  if (!configured || !db || !auth?.currentUser) return null;
  const uid = auth.currentUser.uid;
  try {
    const userSnap = await getDoc(doc(db, "users", uid));
    if (userSnap.exists() && userSnap.data().autoImportDone) return null;
    const [ownSnap, tracksSnap] = await Promise.all([
      getDocs(query(collection(db, "playlists"), where("userId", "==", uid))),
      getDocs(query(collection(db, "tracks"), where("uploadedBy", "==", uid))),
    ]);
    // On ignore la playlist « Titres likés » (auto) et les playlists auto existantes
    const hasRealPlaylist = ownSnap.docs.some(
      (d) => !d.data().liked && !d.data().auto
    );
    if (hasRealPlaylist) {
      // Déjà une playlist : on marque quand même le flag pour ne plus vérifier
      await setDoc(doc(db, "users", uid), { autoImportDone: true }, { merge: true });
      return null;
    }
    const tracks = tracksSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (!tracks.length) return null;
    const ref = await addDoc(collection(db, "playlists"), {
      userId: uid,
      name: "Mes importations",
      cover:
        tracks.find((t) => t.cover)?.cover ||
        "https://picsum.photos/seed/imports/600/600",
      tracks: tracks.map((t) => ({
        id: t.id,
        title: t.title,
        artist: t.artist,
        cover: t.cover,
        youtubeId: t.youtubeId || null,
        downloaded: true,
        chunks: !!t.chunks,
      })),
      trackIds: tracks.map((t) => t.id),
      shared: false,
      shareCode: null,
      collaboratorIds: [],
      auto: true,
      createdAt: serverTimestamp(),
    });
    await setDoc(doc(db, "users", uid), { autoImportDone: true }, { merge: true });
    return ref.id;
  } catch (e) {
    return null;
  }
}

// --- État du lecteur persistant (reprise après perte de connexion / reload) ---
// On stocke { queue, index, position } dans le doc de l'utilisateur.
export async function savePlayerState(state) {
  if (!configured || !db || !auth?.currentUser || !state) return;
  try {
    await setDoc(
      doc(db, "users", auth.currentUser.uid),
      { playerState: { ...state, updatedAt: Date.now() } },
      { merge: true }
    );
  } catch (e) { /* non bloquant : on ignore */ }
}

export async function loadPlayerState() {
  if (!configured || !db || !auth?.currentUser) return null;
  try {
    const snap = await getDoc(doc(db, "users", auth.currentUser.uid));
    const ps = snap.exists() && snap.data().playerState;
    if (ps && Array.isArray(ps.queue) && typeof ps.index === "number") return ps;
  } catch (e) { /* non bloquant : on ignore */ }
  return null;
}

// Paramètres utilisateur (persistés dans Firestore, notifiés en direct)
let settingsCache = { automix: true };
const settingsListeners = new Set();

export function onSettingsChange(cb) {
  settingsListeners.add(cb);
  return () => settingsListeners.delete(cb);
}

export async function getSettings() {
  if (configured && db && auth?.currentUser) {
    try {
      const snap = await getDoc(doc(db, "users", auth.currentUser.uid));
      const st = snap.exists() ? snap.data().settings : null;
      if (st) settingsCache = { automix: st.automix !== false };
    } catch (e) { /* non bloquant : on ignore */ }
  }
  return settingsCache;
}

export async function saveSettings(patch) {
  settingsCache = { ...settingsCache, ...patch };
  if (configured && db && auth?.currentUser) {
    try {
      await setDoc(
        doc(db, "users", auth.currentUser.uid),
        { settings: settingsCache },
        { merge: true }
      );
    } catch (e) { /* non bloquant : on ignore */ }
  }
  settingsListeners.forEach((cb) => cb(settingsCache));
  return settingsCache;
}

// Historique de recherche au niveau du compte (max 5, synchronisé entre appareils)
export async function getSearchHistory() {
  if (!configured || !db || !auth?.currentUser) return [];
  try {
    const snap = await getDoc(doc(db, "users", auth.currentUser.uid));
    return snap.exists() ? snap.data().searchHistory || [] : [];
  } catch (e) {
    return [];
  }
}

export async function addSearchHistory(q) {
  if (!configured || !db || !auth?.currentUser || !q) return [];
  const clean = q.trim();
  if (!clean) return [];
  try {
    const uid = auth.currentUser.uid;
    const snap = await getDoc(doc(db, "users", uid));
    const cur = snap.exists() ? snap.data().searchHistory || [] : [];
    const next = [clean, ...cur.filter((x) => x !== clean)].slice(0, 5);
    await setDoc(
      doc(db, "users", uid),
      { searchHistory: next, updatedAt: serverTimestamp() },
      { merge: true }
    );
    return next;
  } catch (e) {
    return [];
  }
}

// Modifier la pochette d'une playlist (dataURL, redimensionnée côté client)
export async function updatePlaylistCover(playlistId, cover) {
  if (!configured || !db || !auth?.currentUser || !playlistId || !cover) return false;
  try {
    await updateDoc(doc(db, "playlists", playlistId), { cover });
    return true;
  } catch (e) {
    return false;
  }
}

// Renommer une playlist (propriétaire ou collaborateur d'une playlist partagée)
export async function renamePlaylist(playlistId, name) {
  if (!configured || !db || !auth?.currentUser || !playlistId || !name?.trim())
    return false;
  try {
    await updateDoc(doc(db, "playlists", playlistId), { name: name.trim() });
    return true;
  } catch (e) {
    return false;
  }
}

export async function getUserProfile() {
  if (!configured || !db || !auth?.currentUser) return null;
  try {
    const snap = await getDoc(doc(db, "users", auth.currentUser.uid));
    return snap.exists() ? snap.data() : null;
  } catch (e) {
    return null;
  }
}
