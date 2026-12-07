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
} from "firebase/firestore";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { auth, db, configured } from "./firebase";
import config from "../../firebaseConfig";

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

async function directYouTubeI(q) {
  const res = await fetch(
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
  return parseYouTubeI(await res.json());
}

export async function searchYouTube(query) {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  if (configured && db) {
    try {
      const snap = await getDoc(doc(db, "searchCache", q));
      if (snap.exists() && snap.data().results) {
        return snap.data().results.map((r) => ({ id: r.videoId, ...r }));
      }
    } catch (e) {}
  }

  let results = [];
  if (config.searchFunctionUrl) {
    try {
      const res = await fetch(
        `${config.searchFunctionUrl}?q=${encodeURIComponent(query.trim())}`
      );
      if (res.ok) results = await res.json();
    } catch (e) {}
  }
  if (!results.length) {
    try {
      results = await directYouTubeI(query.trim());
    } catch (e) {}
  }

  if (configured && db && results.length) {
    try {
      await setDoc(doc(db, "searchCache", q), {
        query: q,
        results: results.map(({ id, ...r }) => ({ videoId: id, ...r })),
        updatedAt: serverTimestamp(),
      });
    } catch (e) {}
  }
  return results;
}

export async function recordPlay(track) {
  if (!configured || !db || !auth?.currentUser || !track?.id) return;
  try {
    await setDoc(
      doc(db, "userPlays", `${auth.currentUser.uid}_${track.id}`),
      {
        userId: auth.currentUser.uid,
        trackId: track.id,
        title: track.title,
        artist: track.artist,
        count: increment(1),
        lastPlayedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (e) {}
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

export async function logOut() {
  await signOut(auth);
}

export async function createPlaylist(name) {
  if (!configured || !db || !auth?.currentUser) return null;
  const ref = await addDoc(collection(db, "playlists"), {
    userId: auth.currentUser.uid,
    name,
    cover: "https://picsum.photos/seed/" + encodeURIComponent(name) + "/600/600",
    trackIds: [],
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
