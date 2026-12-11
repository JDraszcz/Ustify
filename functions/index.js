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
