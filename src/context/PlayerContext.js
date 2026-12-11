import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Platform, View, Text, StyleSheet } from "react-native";
import { Audio } from "expo-av";
import { onAuthStateChanged } from "firebase/auth";
import { TRACKS } from "../data/tracks";
import { auth } from "../services/firebase";
import {
  recordPlay,
  getYouTubeStreamUrls,
  getCachedYouTubeStreams,
  prefetchYouTubeStreams,
  prefetchTracks,
  prefetchTracksBackground,
  markStreamUrlBad,
  searchYouTube,
  getSettings,
  onSettingsChange,
  getImportedStreamUrl,
  addToLikedPlaylist,
  removeFromLikedPlaylist,
  getLikedPlaylist,
  savePlayerState,
  loadPlayerState,
} from "../services/search";
import { addListenSeconds } from "../services/admin";
// localLibrary : fonctionnalité ISOLÉE (téléchargement des titres dans la base).
// Pour la retirer : supprimer cet import + les appels "localLibrary" ci-dessous.
import {
  LOCAL_LIBRARY_ENABLED,
  getLibraryPlayable,
  autoDownloadTrack,
  downloadFromUrl,
  downloadTrackToLibrary,
  benchmarkAllProxies,
  libraryHas,
  listLibrary,
} from "../services/localLibrary";
import {
  setupMediaSession,
  updateMediaSession,
  notifyNativeBridge,
} from "../services/mediaSession";

const PlayerContext = createContext(null);

export const usePlayer = () => useContext(PlayerContext);

// Normalise un titre pour comparer deux morceaux : on retire les variantes
// ("official music video", "lyrics", "live", "(feat. …)", etc.) afin que
// « Levitating » et « Levitating (Lyrics) » soient reconnus comme identiques.
function normTitle(s) {
  return (s || "")
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/\[.*?\]/g, " ")
    .replace(
      /\b(official|music|video|lyrics?|audio|live|hd|4k|feat|ft|with|prod|remix|version|edit|visualizer|topic|shorts?)\b\.?/g,
      " "
    )
    .replace(/[^a-z0-9àâäéèêëîïôöùûüç]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Vrai si deux titres désignent la même chanson : comparaison du titre
// complet normalisé ET de la partie après « Artiste - » (les résultats
// YouTube sont souvent « Artiste - Titre », donc « Dua Lipa - Levitating »
// et « Levitating (Lyrics) » doivent être reconnus identiques).
function sameSong(a, b) {
  const na = normTitle(a);
  const nb = normTitle(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  // normTitle retire les tirets, donc on découpe sur le titre brut
  const rawPart = (s) => {
    if (!s) return "";
    const i = s.indexOf(" - ");
    return i >= 0 ? s.slice(i + 3) : s;
  };
  return normTitle(rawPart(a)) === normTitle(rawPart(b)) && normTitle(rawPart(a)) !== "";
}

// Ne garde que les champs JSON-sérialisables d'un morceau (pas de File/blob/URI locale)
function sanitizeTrack(t) {
  if (!t || typeof t !== "object") return null;
  const out = {};
  for (const k of [
    "id",
    "title",
    "artist",
    "channel",
    "cover",
    "youtubeId",
    "chunks",
    "url",
    "duration",
    "downloaded",
    "type",
    "uploadedBy",
    "size",
  ]) {
    if (t[k] !== undefined && t[k] !== null) out[k] = t[k];
  }
  return out.id || out.youtubeId ? out : null;
}

// Petite pop-up en bas de page (bords arrondis) pour avertir l'utilisateur
export function NoticeToast() {
  const { notice } = usePlayer();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!notice) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 4500);
    return () => clearTimeout(t);
  }, [notice]);
  if (!visible || !notice) return null;
  return (
    <View style={toastStyles.wrap} pointerEvents="none">
      <Text style={toastStyles.text}>{notice}</Text>
    </View>
  );
}

const toastStyles = StyleSheet.create({
  wrap: {
    position: "absolute",
    bottom: 104,
    left: 20,
    right: 20,
    zIndex: 200,
    backgroundColor: "rgba(40,40,40,0.97)",
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  text: { color: "#fff", fontSize: 13.5, fontWeight: "600", textAlign: "center" },
});

export function PlayerProvider({ children }) {
  const [queue, setQueue] = useState(TRACKS);
  const [index, setIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  // Refs miroir (pour les écouteurs d'événements globaux type visibilitychange)
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const indexRef = useRef(index);
  indexRef.current = index;
  // Morceau réellement affiché (lancé) : ne change que quand la lecture du
  // nouveau morceau démarre vraiment, pas au clic (qui garde l'ancien
  // affiché pendant le chargement, avec une animation de transition).
  const [displayedTrack, setDisplayedTrack] = useState(null);
  const trackRef = useRef(null);
  const isPlayingRef = useRef(false);
  isPlayingRef.current = isPlaying;
  // Saut automatique au morceau suivant quand AUCUNE source ne répond :
  // compteur d'échecs consécutifs (évite une boucle infinie) + état réel de
  // l'iframe YouTube + ref vers next() (défini plus bas dans le composant).
  const consecutiveFailsRef = useRef(0);
  const ytPlayingRef = useRef(false);
  const nextRef = useRef(null);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState("off"); // 'off' | 'all' | 'one'
  const [liked, setLiked] = useState({});
  // Volume (0..1), persisté : s'applique à l'audio web et au lecteur natif
  const [volume, setVolumeState] = useState(() => {
    try {
      const v = parseFloat(window.localStorage.getItem("ustifyVolume"));
      return isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
    } catch (e) {
      return 1;
    }
  });
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const setVolume = useCallback((v) => {
    const nv = Math.max(0, Math.min(1, isFinite(v) ? v : 1));
    volumeRef.current = nv;
    setVolumeState(nv);
    try {
      window.localStorage.setItem("ustifyVolume", String(nv));
    } catch (e) { /* non bloquant : on ignore */ }
    const a = webAudioRef.current;
    if (a) {
      try { a.volume = nv; } catch (e) { /* non bloquant : on ignore */ }
    }
    if (soundRef.current && soundRef.current.setVolumeAsync) {
      soundRef.current.setVolumeAsync(nv).catch(() => {});
    }
  }, []);
  // Pop-up d'avertissement (toutes les sources ont échoué)
  const [notice, setNotice] = useState("");
  const showNotice = useCallback((msg) => setNotice(msg), []);

  const soundRef = useRef(null);
  const webAudioRef = useRef(null);
  const onEndedRef = useRef(null);
  const webViewRef = useRef(null);
  // Compteur de génération : chaque changement de morceau l'incrémente,
  // ce qui invalide les lectures de flux YouTube encore en cours de résolution
  const playIdRef = useRef(0);
  // Automix : transitions en fondu entre les morceaux (réglable dans Paramètres)
  const automixRef = useRef(true);
  const crossfadeTimerRef = useRef(null);
  // TOUS les éléments <audio> vivants (y compris celui en cours de fondu sortant,
  // qui n'est plus référencé par webAudioRef) : permet de tout arrêter à coup sûr.
  const liveAudiosRef = useRef(new Set());

  // Arrête et démonte tous les audios vivants sauf "except" (s'il est fourni)
  const stopAllAudio = useCallback((except) => {
    const set = liveAudiosRef.current;
    set.forEach((a) => {
      if (a !== except) {
        a.__dead = true;
        try {
          a.pause();
          a.src = "";
        } catch (e) { /* non bloquant : on ignore */ }
      }
    });
    liveAudiosRef.current = new Set(except ? [except] : []);
    if (!except) webAudioRef.current = null;
  }, []);

  const dropAudio = useCallback((a) => {
    liveAudiosRef.current.delete(a);
  }, []);

  useEffect(() => {
    getSettings().then((s) => {
      automixRef.current = s.automix !== false;
    });
    return onSettingsChange((s) => {
      automixRef.current = s.automix !== false;
    });
  }, []);

  // --- Reprise de lecture : restauration de la file + morceau en cours ---
  const restoredRef = useRef(false);
  // Position à appliquer dès que le flux restauré est prêt (rechargement)
  const pendingSeekRef = useRef(0);
  const playTrackAtRef = useRef(null);
  // Autoplay bloqué par le navigateur : on retente la lecture au 1er geste
  const pendingPlayRef = useRef(false);
  // Favoris rechargés depuis Firestore à la connexion : plus perdus au rechargement
  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (u) => {
      if (!u) return;
      getLikedPlaylist()
        .then((p) => {
          if (!p) return;
          const ids =
            p.trackIds && p.trackIds.length
              ? p.trackIds
              : (p.tracks || []).map((t) => t.id || t);
          const m = {};
          ids.forEach((id) => {
            if (id) m[id] = true;
          });
          setLiked(m);
        })
        .catch(() => {});
    });
  }, []);
  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, async (u) => {
      if (!u || restoredRef.current) return;
      restoredRef.current = true;
      const ps = await loadPlayerState();
      if (!ps || !ps.queue.length) return;
      const q = ps.queue.map(sanitizeTrack).filter(Boolean);
      if (!q.length || ps.index < 0 || ps.index >= q.length) return;
      setQueue(q);
      setIndex(ps.index);
      setPosition(ps.position || 0);
      setDuration((q[ps.index].duration || 0) * 1000);
      // Reprise automatique à la position sauvegardée : on lance la lecture
      // et le seek est appliqué dès que le flux est prêt (pendingSeekRef).
      pendingSeekRef.current = ps.position || 0;
      playTrackAtRef.current(ps.index, q);
    });
  }, []);

  // --- Persistance de la file (précédent / actuel / suivant) + position ---
  const posRef = useRef(0);
  posRef.current = position;
  const stateRef = useRef({ queue, index });
  stateRef.current = { queue, index };
  useEffect(() => {
    if (!auth?.currentUser) return;
    const t = setTimeout(() => {
      const { queue: q, index: i } = stateRef.current;
      if (i < 0 || !q[i]) return;
      savePlayerState({
        queue: q.map(sanitizeTrack).filter(Boolean),
        index: i,
        position: posRef.current,
      });
    }, 600);
    return () => clearTimeout(t);
  }, [queue, index]);

  // Position sauvegardée régulièrement pendant la lecture
  useEffect(() => {
    if (!isPlaying || !auth?.currentUser) return;
    const t = setInterval(() => {
      const { queue: q, index: i } = stateRef.current;
      if (i < 0 || !q[i]) return;
      savePlayerState({
        queue: q.map(sanitizeTrack).filter(Boolean),
        index: i,
        position: posRef.current,
      });
      // Temps d'écoute réel : +5 s par tranche de 5 s de lecture en cours
      addListenSeconds(5);
    }, 5000);
    return () => clearInterval(t);
  }, [isPlaying]);



  const stopCrossfade = useCallback(() => {
    if (crossfadeTimerRef.current) {
      clearInterval(crossfadeTimerRef.current);
      crossfadeTimerRef.current = null;
    }
  }, []);

  // Fondu croisé : le nouveau morceau monte en volume pendant que l'ancien baisse
  const startCrossfade = useCallback(
    (oldA, newA) => {
      const FADE = 3500;
      const start = Date.now();
      stopCrossfade();
      newA.volume = 0;
      crossfadeTimerRef.current = setInterval(() => {
        const p = Math.min(1, (Date.now() - start) / FADE);
        const v = volumeRef.current;
        try {
          newA.volume = Math.max(0, Math.min(1, p)) * v;
          oldA.volume = Math.max(0, Math.min(1, 1 - p)) * v;
        } catch (e) { /* non bloquant : on ignore */ }
        if (p >= 1) {
          stopCrossfade();
          try {
            oldA.pause();
            oldA.src = "";
          } catch (e) { /* non bloquant : on ignore */ }
          liveAudiosRef.current.delete(oldA);
        }
      }, 50);
    },
    [stopCrossfade]
  );
  const track = index >= 0 ? queue[index] : null;
  trackRef.current = track;
  // Si la file est vidée, on n'affiche plus rien
  useEffect(() => {
    if (!track) setDisplayedTrack(null);
  }, [track]);
  // "local" = fichier local OU musique importée sur le serveur (url distante)
  const isLocal = !!(track && ((track.downloaded && track.localUri) || track.url || track.chunks));

    // Plus de lecteur YouTube embarqué : no-op conservé pour compatibilité
  const youtubeCommand = useCallback(() => {}, []);

  // Si l'autoplay est bloqué (rechargement sans geste), la lecture reprend
  // au premier geste utilisateur (clic / toucher).
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const retry = () => {
      if (!pendingPlayRef.current) return;
      // On laisse d'abord le clic éventuel (pause/play manuel) se traiter :
      // togglePlay annule pendingPlayRef, donc une pause volontaire gagne.
      setTimeout(() => {
        if (!pendingPlayRef.current) return;
        pendingPlayRef.current = false;
        const a = webAudioRef.current;
        if (a) {
          if (a.paused) {
            a.play()
              .then(() => setIsPlaying(true))
              .catch(() => {});
          }
        } else {
          try { youtubeCommand("play"); } catch (e) { /* non bloquant : on ignore */ }
          setIsPlaying(true);
        }
      }, 150);
    };
    window.addEventListener("pointerdown", retry);
    window.addEventListener("touchstart", retry);
    return () => {
      window.removeEventListener("pointerdown", retry);
      window.removeEventListener("touchstart", retry);
    };
  }, [youtubeCommand]);

  // --- Perte de connexion : on relance la lecture au retour du réseau ---
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    let wasPlaying = false;
    const onOff = () => {
      const a = webAudioRef.current;
      wasPlaying = (a && !a.paused) || (!a && isPlaying);
    };
    const onOn = () => {
      if (!wasPlaying) return;
      wasPlaying = false;
      const a = webAudioRef.current;
      if (a) {
        if (a.paused) a.play().catch(() => {});
        setIsPlaying(true);
      } else {
        try { youtubeCommand("play"); } catch (e) { /* non bloquant : on ignore */ }
        setIsPlaying(true);
      }
    };
    window.addEventListener("offline", onOff);
    window.addEventListener("online", onOn);
    return () => {
      window.removeEventListener("offline", onOff);
      window.removeEventListener("online", onOn);
    };
  }, [isPlaying, youtubeCommand]);

  const stopLocal = useCallback(async () => {
    stopCrossfade();
    if (Platform.OS === "web") {
      stopAllAudio(null); // arrête aussi un éventuel fondu sortant encore en cours
      webAudioRef.current = null;
      return;
    }
    if (soundRef.current) {
      try {
        await soundRef.current.unloadAsync();
      } catch (e) { /* non bloquant : on ignore */ }
      soundRef.current = null;
    }
  }, [stopCrossfade, stopAllAudio]);

  const playLocal = useCallback(
    async (t, myId) => {
      await stopLocal();
      // Un autre morceau a été lancé pendant l'attente : on abandonne
      if (myId !== undefined && myId !== playIdRef.current) return;
      if (Platform.OS === "web") {
        // expo-av n'a pas de module natif sur web : on utilise un
        // HTMLAudioElement directement.
        // Musique importée sur le serveur : on reconstitue le flux depuis Firestore.
        const src =
          t.localUri || t.url || (t.chunks ? await getImportedStreamUrl(t) : null);
        if (!src) {
          showNotice("Impossible de charger cette musique importée.");
          return;
        }
        const a = new window.Audio(src);
        a.preload = "auto";
        try { a.volume = volumeRef.current; } catch (e) { /* non bloquant : on ignore */ }
        webAudioRef.current = a;
        liveAudiosRef.current.add(a);
        a.onloadedmetadata = () => {
          setDuration(
            isFinite(a.duration) && a.duration > 0 ? a.duration * 1000 : (t.duration || 0) * 1000
          );
          const p = pendingSeekRef.current;
          if (p > 0) {
            pendingSeekRef.current = 0;
            try { a.currentTime = p / 1000; } catch (e) { /* non bloquant : on ignore */ }
            setPosition(p);
          }
        };
        a.ontimeupdate = () => setPosition(a.currentTime * 1000);
        a.onplay = () => {
          setIsPlaying(true);
          setDisplayedTrack(t);
        };
        a.onpause = () => setIsPlaying(false);
        a.onended = () => {
          liveAudiosRef.current.delete(a);
          setIsPlaying(false);
          if (onEndedRef.current) onEndedRef.current();
        };
        a.onerror = () => {
          liveAudiosRef.current.delete(a);
          // Erreur de chargement gérée : message utilisateur + morceau suivant
          showNotice("Impossible de lire ce morceau importé. Morceau suivant…");
          if (nextRef.current) nextRef.current(true);
        };
        try {
          await a.play();
          setDisplayedTrack(t);
        } catch (e) {
          if (e && e.name === "NotAllowedError") pendingPlayRef.current = true;
          else showNotice("Impossible de lire ce morceau importé. Morceau suivant…");
          if (e && e.name !== "NotAllowedError" && nextRef.current) nextRef.current(true);
        }
        setIsPlaying(true);
        setDuration(t.duration * 1000);
        return;
      }
      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
      });
      const { sound } = await Audio.Sound.createAsync(
        { uri: t.localUri },
        { shouldPlay: true },
        (status) => {
          if (!status.isLoaded) return;
          setPosition(status.positionMillis || 0);
          setDuration(status.durationMillis || t.duration * 1000);
          setIsPlaying(status.isPlaying);
          if (status.isPlaying) setDisplayedTrack(t);
          if (status.didJustFinish) {
            setIsPlaying(false);
            // Morceau local terminé (natif) : on enchaîne comme pour un flux
            // (répétition prise en compte via onEnded)
            if (onEndedRef.current) onEndedRef.current();
          }
        }
      );
      soundRef.current = sound;
      try {
        await sound.setVolumeAsync(volumeRef.current);
      } catch (e) { /* non bloquant : on ignore */ }
      setIsPlaying(true);
      setDuration(t.duration * 1000);
    },
    [stopLocal, stopCrossfade, showNotice]
  );

  // Web : essaie chaque URL de flux à son tour, repli -> onExhausted (iframe YT)
  const playWebStream = useCallback((t, urls, onExhausted, myId) => {
    // Flux éventuellement en cours de lecture : on le capture UNE SEULE FOIS
    // pour pouvoir faire un fondu croisé (automix) ou l'arrêter proprement
    const prev = webAudioRef.current;
    const stopPrev = (fadeInto) => {
      // Balaye d'abord tous les audios parasites (ex-fondu sortant encore actif)
      stopAllAudio(fadeInto || prev || null);
      if (prev && prev !== fadeInto) liveAudiosRef.current.add(prev);
      if (!prev || prev === fadeInto) return;
      if (automixRef.current && !prev.paused && fadeInto) {
        startCrossfade(prev, fadeInto);
      } else {
        try {
          prev.pause();
          prev.src = "";
        } catch (e) { /* non bloquant : on ignore */ }
        liveAudiosRef.current.delete(prev);
      }
    };
    const tryNext = (list) => {
      // Un autre morceau a été lancé entre-temps : on abandonne silencieusement
      if (myId !== undefined && myId !== playIdRef.current) {
        stopPrev(null);
        return;
      }
      if (!list.length) {
        stopPrev(null);
        // Toutes les sources ont été testées sans succès : on avertit l'utilisateur
        if (myId === undefined || myId === playIdRef.current) {
          showNotice("Impossible de lire ce morceau : toutes les sources ont échoué. Réessayez plus tard.");
        }
        if (onExhausted) onExhausted();
        return;
      }
      // Les 3 premières URLs sont lancées EN PARALLÈLE : la première qui
      // démarre réellement gagne et les autres sont tuées immédiatement
      // (gros gain quand plusieurs sources sont lentes ou mortes).
      const batch = list.slice(0, 3);
      const rest = list.slice(batch.length);
      let won = false;
      let notAllowed = 0;
      const batchAudios = [];
      const kill = (a) => {
        a.__dead = true;
        try { a.pause(); a.src = ""; } catch (e) { /* non bloquant : on ignore */ }
        liveAudiosRef.current.delete(a);
      };
      const allDead = () => batchAudios.every((x) => x.__dead);
      const failOne = (a, url) => {
        kill(a);
        if (t && t.youtubeId) markStreamUrlBad(t.youtubeId, url); // URL morte : plus retentée
        if (won) return;
        if (myId !== undefined && myId !== playIdRef.current) return;
        if (allDead()) {
          if (notAllowed >= batch.length) {
            // Autoplay bloqué partout : on garde le morceau et on retente au 1er geste
            pendingPlayRef.current = true;
            setIsPlaying(false);
            return;
          }
          tryNext(rest);
        }
      };
      const winOne = (a) => {
        if (won) return;
        won = true;
        consecutiveFailsRef.current = 0; // une source a fonctionné : on reset le compteur
        webAudioRef.current = a;
        batchAudios.forEach((x) => { if (x !== a) kill(x); });
        stopPrev(a); // fondu croisé vers le nouveau flux si automix actif
        setIsPlaying(true);
        setDisplayedTrack(t); // le nouveau morceau est réellement lancé
        autoDownloadTrack(t); // localLibrary : télécharge le titre en base en arrière-plan
      };
      batch.forEach((url) => {
        const a = new window.Audio(url);
        a.preload = "auto";
        try { a.volume = volumeRef.current; } catch (e) { /* non bloquant : on ignore */ }
        batchAudios.push(a);
        liveAudiosRef.current.add(a);
        const isWinner = () => won && webAudioRef.current === a;
        a.onloadedmetadata = () => {
          // La durée est la même quel que soit le candidat : on la renseigne
          // TOUJOURS (même avant qu'un gagnant existe, sinon la durée resterait
          // à 0 pour les morceaux lancés automatiquement)
          if (isFinite(a.duration) && a.duration > 0) setDuration(a.duration * 1000);
          else if (t.duration > 0) setDuration(t.duration * 1000);
          if (!isWinner()) return;
          const p = pendingSeekRef.current;
          if (p > 0) {
            pendingSeekRef.current = 0;
            try { a.currentTime = p / 1000; } catch (e) { /* non bloquant : on ignore */ }
            setPosition(p);
          }
        };
        const stall = setInterval(() => {
          if (!isWinner()) { clearInterval(stall); return; }
          if (a.ended || (isFinite(a.duration) && a.duration > 0 && a.currentTime >= a.duration - 0.3)) {
            if (onEndedRef.current) onEndedRef.current();
            return;
          }
          if (!a.paused && a.readyState >= 2 && a.currentTime > 0) {
            // le flux avance : rien à faire
          } else if (!a.paused && a.currentTime === 0 && a.readyState < 2) {
            // démarrage bloqué : le watchdog gère
          } else if (
            isPlayingRef.current &&
            a.paused &&
            !a.ended &&
            a.currentTime > 0 &&
            a.readyState >= 2
          ) {
            a.play().catch(() => {});
          }
        }, 2000);
        a.ontimeupdate = () => {
          if (!isWinner()) return;
          setPosition(a.currentTime * 1000);
          if (
            automixRef.current &&
            a.duration > 0 &&
            a.duration - a.currentTime < 4 &&
            !a.__xfaded
          ) {
            a.__xfaded = true;
            if (onEndedRef.current) onEndedRef.current();
          }
        };
        a.onplay = () => { if (isWinner()) setIsPlaying(true); };
        a.onpause = () => { if (isWinner()) setIsPlaying(false); };
        a.onended = () => {
          clearInterval(stall);
          liveAudiosRef.current.delete(a);
          if (!isWinner()) return;
          setIsPlaying(false);
          if (onEndedRef.current) onEndedRef.current();
        };
        // Watchdog : si ce candidat ne démarre pas en 2 s, il est tué et on
        // passe à la suite si tout le batch a échoué.
        const watchdog = setTimeout(() => {
          if (won || a.__dead) return;
          if (a.readyState < 2 && a.currentTime === 0) failOne(a, url);
        }, 2000);
        a.oncanplay = () => clearTimeout(watchdog);
        a.onerror = () => {
          if (won || a.__dead) return;
          clearTimeout(watchdog);
          clearInterval(stall);
          failOne(a, url);
        };
        a.play()
          .then(() => {
            if (won) { if (webAudioRef.current !== a) kill(a); return; }
            if (myId !== undefined && myId !== playIdRef.current) { kill(a); return; }
            clearTimeout(watchdog);
            winOne(a);
          })
          .catch((err) => {
            if (won || a.__dead) return;
            clearTimeout(watchdog);
            clearInterval(stall);
            if (err && err.name === "NotAllowedError") {
              notAllowed++;
              failOne(a, url);
              return;
            }
            failOne(a, url);
          });
      });
    };
    tryNext(urls);
  }, [startCrossfade, stopAllAudio, showNotice]);

  const playTrackAt = useCallback(
    async (i, list, manual) => {
      const q = list || queue;
      let t = q[i];
      if (!t) return;
      // Incrémente la génération : invalide toute lecture de flux encore en attente
      const myId = ++playIdRef.current;
      recordPlay(t, manual); // manual=true uniquement sur clic utilisateur
      if (list && list !== queue) setQueue(list);
      setIndex(i);
      setPosition(0);
      setDuration(
        isFinite(t.duration) && t.duration > 0 ? t.duration * 1000 : 0
      );
      // Précharge les 3 prochains titres de la file d'attente (supprime la latence)
      const upcoming = [];
      for (let k = 1; k <= 5 && k < q.length; k++) {
        const nt = q[i + k];
        if (nt && nt.youtubeId) {
          upcoming.push({
            id: nt.youtubeId,
            title: nt.title,
            channel: nt.artist,
            cover: nt.cover,
          });
        }
      }
      if (upcoming.length) prefetchYouTubeStreams(upcoming);

      // Bibliothèque locale (localLibrary) : si le titre a déjà été téléchargé
      // dans la base, on le joue DIRECTEMENT depuis Firestore — instantané,
      // aucune source externe à résoudre.
      if (LOCAL_LIBRARY_ENABLED && t.youtubeId) {
        try {
          const lib = await getLibraryPlayable(t.youtubeId);
          if (lib && myId === playIdRef.current) {
            t = {
              ...t,
              id: lib.id,
              url: lib.url,
              localUri: lib.url,
              chunks: 1,
              downloaded: true,
              fromLibrary: true,
            };
          }
        } catch (e) { /* non bloquant : on ignore */ }
      }

      if ((t.downloaded && t.localUri) || t.url || t.chunks) {
        youtubeCommand("pause");
        playLocal(t, myId);
      } else if (t.youtubeId) {
        // Automix : on garde l'ancien flux pour le fondu croisé (géré dans playWebStream)
        // UNIQUEMENT s'il est réellement en lecture. Un morceau en pause est
        // arrêté immédiatement : sinon le watchdog "stall" le relancerait pendant
        // le chargement du nouveau titre (setIsPlaying(true) est posé plus bas).
        const curAudio = webAudioRef.current;
        if (automixRef.current && curAudio && !curAudio.paused) stopCrossfade();
        else stopLocal();
        youtubeCommand("pause");
        setIsPlaying(false);
        if (Platform.OS === "web") {
          // Sur web : flux audio direct uniquement (Invidious/Piped/proxys lus
          // par un <audio> natif). PLUS de lecteur/iframe YouTube : si aucune
          // source ne répond, on passe directement au morceau suivant.
          const skipUnplayable = () => {
            if (myId !== playIdRef.current) return;
            consecutiveFailsRef.current += 1;
            if (consecutiveFailsRef.current <= 5 && nextRef.current) nextRef.current(true);
          };
          setIsPlaying(true);
          // Quand toutes les URLs connues échouent (cache expiré, hôte mort),
          // on re-résout UNE FOIS les flux en ignorant le cache avant de
          // basculer sur l'iframe YouTube.
          let retriedFresh = false;
          const onExhausted = () => {
            clearTimeout(globalTo);
            if (!retriedFresh) {
              retriedFresh = true;
              getYouTubeStreamUrls(t.youtubeId, true)
                .then((urls) => {
                  if (myId !== playIdRef.current) return;
                  if (urls && urls.length) playWebStream(t, urls, () => skipUnplayable(), myId);
                  else skipUnplayable();
                })
                .catch(() => skipUnplayable());
            } else {
              skipUnplayable();
            }
          };
          // Garde-fou global : si aucune source n'est jouable dans les 20 s,
          // on bascule sur le lecteur iframe YouTube quoi qu'il arrive.
          const globalTo = setTimeout(() => {
            if (myId !== playIdRef.current) return;
            const a = webAudioRef.current;
            if (!a || a.paused || a.currentTime === 0) {
              showNotice("Impossible de lire ce morceau : aucune source n'a répondu. Morceau suivant…");
              skipUnplayable();
            }
          }, 9000);
          const cached = getCachedYouTubeStreams(t.youtubeId);
          if (cached && cached.length) {
            playWebStream(t, cached, onExhausted, myId);
          } else {
            // La résolution des flux elle-même est limitée à 15 s
            const resolveTo = setTimeout(() => {
              if (myId !== playIdRef.current) return;
              clearTimeout(globalTo);
              skipUnplayable();
            }, 6000);
            getYouTubeStreamUrls(t.youtubeId)
              .then((urls) => {
                clearTimeout(resolveTo);
                if (myId !== playIdRef.current) return;
                if (urls.length) playWebStream(t, urls, onExhausted, myId);
                else { clearTimeout(globalTo); skipUnplayable(); }
              })
              .catch(() => { clearTimeout(resolveTo); clearTimeout(globalTo); skipUnplayable(); });
          }
        } else {
          youtubeCommand("load", t.youtubeId);
          youtubeCommand("play");
          setIsPlaying(true);
        }
      }
      // Reprise après rechargement : applique la position sauvegardée une fois
      // le lecteur prêt (l'audio web l'applique déjà dans onloadedmetadata).
      const ps = pendingSeekRef.current;
      if (ps > 0) {
        setTimeout(() => {
          try {
            const a = webAudioRef.current;
            if (a) {
              a.currentTime = ps / 1000;
              setPosition(ps);
            } else if (soundRef.current) {
              soundRef.current.setPositionAsync(ps).catch(() => {});
            } else {
              youtubeCommand("seek", ps / 1000);
            }
          } catch (e) { /* non bloquant : on ignore */ }
        }, 1500);
      }
    },
    [queue, playLocal, stopLocal, stopCrossfade, youtubeCommand, showNotice]
  );
  playTrackAtRef.current = playTrackAt;

  const togglePlay = useCallback(() => {
    if (!track) return;
    pendingPlayRef.current = false; // toute action manuelle de lecture/pause gagne
    if (isLocal || webAudioRef.current) {
      if (Platform.OS === "web") {
        const a = webAudioRef.current;
        if (a) {
          // Décision basée sur l'état RÉEL de l'audio (pas du state React,
          // qui peut être en retard d'un cycle après un geste)
          if (!a.paused) {
            a.pause();
            stopAllAudio(a); // tue tout éventuel fondu sortant encore actif
            setIsPlaying(false);
          } else {
            a.play().catch(() => {});
            setIsPlaying(true);
          }
        } else {
          setIsPlaying(!isPlaying);
        }
      } else if (isPlaying) {
        soundRef.current?.pauseAsync();
        setIsPlaying(false);
      } else {
        soundRef.current?.playAsync();
        setIsPlaying(true);
      }
    } else {
      youtubeCommand(isPlaying ? "pause" : "play");
      setIsPlaying(!isPlaying);
    }
  }, [track, isLocal, isPlaying, youtubeCommand, stopAllAudio]);

  const seekTo = useCallback(
    (ms) => {
      setPosition(ms);
      if (isLocal || webAudioRef.current) {
        if (Platform.OS === "web") {
          if (webAudioRef.current) webAudioRef.current.currentTime = ms / 1000;
        } else {
          soundRef.current?.setPositionAsync(ms);
        }
      } else {
        youtubeCommand("seek", ms / 1000);
      }
    },
    [isLocal, youtubeCommand]
  );

  const next = useCallback((manual) => {
    if (!queue.length) return;
    // Le morceau suivant doit être OBLIGATOIREMENT un titre différent de
    // celui qu'on vient d'écouter (même chanson proposée par une autre
    // chaîne = ignorée).
    const cur = track?.title;
    const candidates = queue
      .map((_, k) => k)
      .filter((k) => k !== index && (!cur || !sameSong(queue[k]?.title, cur)));
    let i;
    if (candidates.length) {
      i = shuffle
        ? candidates[Math.floor(Math.random() * candidates.length)]
        : candidates.find((k) => k > index) ?? candidates[0];
    } else if (shuffle) {
      do {
        i = Math.floor(Math.random() * queue.length);
      } while (queue.length > 1 && i === index);
    } else {
      i = (index + 1) % queue.length;
    }
    playTrackAt(i, undefined, manual);
  }, [queue, index, shuffle, track, playTrackAt]);

  // Ref vers next() pour le saut automatique après échec total des sources
  useEffect(() => {
    nextRef.current = next;
  }, [next]);

  const previous = useCallback((manual) => {
    if (position > 3000) {
      seekTo(0);
      return;
    }
    const i = (index - 1 + queue.length) % queue.length;
    playTrackAt(i, undefined, manual);
  }, [position, index, queue.length, seekTo, playTrackAt]);

  // Préchargement : à chaque nouveau morceau lancé, on précharge les 3 suivants
  useEffect(() => {
    if (!queue.length || index < 0) return;
    // À chaque morceau n qui démarre, on précharge jusqu'à n+3 :
    // quand on passe à n+1, l'effet se rejoue et on charge jusqu'à n+4, etc.
    prefetchTracks(queue.slice(index + 1), 3);
  }, [index, queue, displayedTrack && displayedTrack.id]);

  // Préchargement AGRESSIF en arrière-plan (écran éteint / appli en background) :
  // dès que la page est masquée, on résout et on warm les 6 prochains morceaux
  // (résolution forcée si le cache est vide), puis on re-vérifie toutes les 15 s
  // tant que la page reste cachée pour remplir le cache des morceaux suivants.
  // Sans ça, quand le téléphone est en veille, aucune source n'est chargée et
  // la file d'attente s'interrompt à la fin du morceau en cours.
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    let timer = null;
    const runDeep = () => {
      const q = queueRef.current;
      const i = indexRef.current;
      if (!q.length || i < 0) return;
      prefetchTracksBackground(q.slice(i + 1), 6);
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") {
        runDeep();
        if (timer) clearInterval(timer);
        timer = setInterval(runDeep, 15000);
      } else {
        if (timer) clearInterval(timer);
        timer = null;
        // De retour au premier plan : préchargement normal des 3 suivants
        const q = queueRef.current;
        const i = indexRef.current;
        if (q.length && i >= 0) prefetchTracks(q.slice(i + 1), 3);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    // Si la page démarre déjà cachée (reprise en arrière-plan), lancer tout de suite
    if (document.visibilityState === "hidden") onVis();
    // Poignée de test : simule le préchargement arrière-plan
    if (typeof window !== "undefined") {
      window.__ustifyBgPrefetch = (n = 6) => {
        const q = queueRef.current;
        const i = indexRef.current;
        prefetchTracksBackground(q.slice(i + 1), n);
        return q.slice(i + 1, i + 1 + n).map((t) => t && (t.youtubeId || t.id));
      };
    }
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      if (timer) clearInterval(timer);
    };
  }, []);

  // --- Media Session (web) + pont natif APK : lecture en arrière-plan / écran éteint ---
  const controlsRef = useRef(null);
  controlsRef.current = {
    play: () => {
      if (track && !isPlaying) togglePlay();
    },
    pause: () => {
      if (isPlaying) togglePlay();
    },
    next: () => next(true),
    previous: () => previous(true),
    seekBy: (d) =>
      seekTo(Math.max(0, Math.min(duration || 0, position + d * 1000))),
  };
  useEffect(() => {
    setupMediaSession(() => controlsRef.current);
  }, []);
  useEffect(() => {
    updateMediaSession(track, isPlaying);
    notifyNativeBridge(track, isPlaying, duration);
  }, [track, isPlaying, duration]);

  // Fin de la file d'attente : enchaîne sur un morceau du même artiste/genre
  // (radio automatique) et précharge les suivants
  const radioNext = useCallback(async () => {
    const t = track;
    if (!t) {
      next();
      return;
    }
    try {
      const q =
        t.artist && t.artist !== "YouTube" ? `${t.artist} official audio` : t.title;
      const res = await searchYouTube(q);
      // On écarte le morceau en cours ET les mêmes chansons proposées par
      // d'autres chaînes (variantes "lyrics"/"official"/« Artiste - » comprises)
      const candidates = res
        .filter(
          (v) =>
            `yt-${v.id}` !== t.id &&
            !sameSong(v.title, t.title) &&
            normTitle(v.title) !== ""
        )
        .slice(0, 8);
      if (candidates.length) {
        // Précharge les morceaux suivants de la radio (zéro latence)
        prefetchYouTubeStreams(candidates.slice(1, 4));
        // Choix aléatoire parmi les candidats (pas toujours le premier)
        const v = candidates[Math.floor(Math.random() * candidates.length)];
        const item = {
          id: `yt-${v.id}`,
          title: v.title,
          artist: v.channel,
          cover: v.cover,
          duration: v.lengthSeconds || 0,
          downloaded: false,
          youtubeId: v.id,
        };
        const list = [...queue, item];
        setQueue(list);
        playTrackAt(list.length - 1, list, false); // radio auto : pas un clic
        return;
      }
    } catch (e) { /* non bloquant : on ignore */ }
    next();
  }, [track, queue, next, playTrackAt]);

  const onEnded = useCallback(() => {
    if (repeat === "one") {
      seekTo(0);
      if (isLocal || webAudioRef.current) {
        if (Platform.OS === "web") {
          if (webAudioRef.current) webAudioRef.current.play().catch(() => {});
        } else {
          soundRef.current?.playAsync();
        }
      } else youtubeCommand("play");
      setIsPlaying(true);
    } else if (shuffle || index < queue.length - 1) {
      next();
    } else if (repeat === "all") {
      // « Répéter tout » : on continue en fin de file (radio / rebouclage)
      radioNext();
    } else {
      // Répétition désactivée : on s'arrête nettement en fin de file d'attente
      setIsPlaying(false);
      seekTo(0);
    }
  }, [repeat, seekTo, isLocal, youtubeCommand, next, shuffle, index, queue.length, radioNext]);

  onEndedRef.current = onEnded;

  const onYouTubeMessage = useCallback(
    (event) => {
      try {
        const data = JSON.parse(event.nativeEvent.data);
        if (data.type === "state") {
          if (typeof data.currentTime === "number")
            setPosition(data.currentTime * 1000);
          if (typeof data.duration === "number" && data.duration > 0)
            setDuration(data.duration * 1000);
          if (data.state === "playing") {
            setIsPlaying(true);
            ytPlayingRef.current = true;
            consecutiveFailsRef.current = 0;
            if (trackRef.current) setDisplayedTrack(trackRef.current);
          }
          if (data.state === "paused") { setIsPlaying(false); ytPlayingRef.current = false; }
          if (data.state === "ended") { ytPlayingRef.current = false; onEnded(); }
        }
      } catch (e) { /* non bloquant : on ignore */ }
    },
    [onEnded]
  );

  useEffect(() => {
    return () => {
      stopLocal();
    };
  }, [stopLocal]);

  const playYouTubeItem = useCallback(
    (item) => {
      playTrackAt(0, [item], true);
    },
    [playTrackAt]
  );

  const addToQueue = useCallback((t) => {
    if (!t) return;
    setQueue((q) => (q.some((x) => x.id === t.id) ? q : [...q, t]));
  }, []);

  // Ajoute à la file d'attente des morceaux SIMILAIRES au titre donné
  // (même s'ils n'ont pas été demandés dans la recherche) : la file ne se
  // limite pas à la liste des résultats proposés.
  const appendRadio = useCallback(
    async (t, count = 10) => {
      if (!t) return;
      try {
        const q =
          t.artist && t.artist !== "YouTube"
            ? `${t.artist} official audio`
            : t.title;
        const res = await searchYouTube(q);
        const candidates = res
          .filter(
            (v) =>
              `yt-${v.id}` !== t.id &&
              !sameSong(v.title, t.title) &&
              normTitle(v.title) !== ""
          )
          .slice(0, count);
        if (candidates.length) prefetchYouTubeStreams(candidates.slice(0, 3));
        candidates.forEach((v) =>
          addToQueue({
            id: `yt-${v.id}`,
            title: v.title,
            artist: v.channel,
            cover: v.cover,
            duration: v.lengthSeconds || 0,
            downloaded: false,
            youtubeId: v.id,
          })
        );
      } catch (e) { /* non bloquant : on ignore */ }
    },
    [addToQueue]
  );



  // Handle debug (utile aussi pour la coquille native) : file d'attente courante
  if (typeof window !== "undefined") {
    window.__ustifyQueue = queue;
    window.__ustifyIndex = index;
    window.__ustifyAppendRadio = appendRadio;
    window.__ustifyDisplayed = displayedTrack;
    window.__ustifyDuration = duration;
    window.__ustifyPosition = position;
    window.__ustifyPlayAt = (i, list) => playTrackAt(i, list, true);
    window.__ustifyDownload = (u, onProgress) => downloadFromUrl(u, onProgress);
    window.__ustifyDownloadTrack = (t, onProgress) => downloadTrackToLibrary(t, onProgress);
    window.__ustifyBenchmarkAll = (n, target) => benchmarkAllProxies(n, target);
    window.__ustifyLibraryHas = (id) => libraryHas(id);
    window.__ustifyLibraryList = () => listLibrary();
    window.__ustifyCurrentSrc = () => (webAudioRef.current ? webAudioRef.current.src : null);
  }

  const value = {
    queue,
    index,
    track,
    displayedTrack,
    playYouTubeItem,
    isPlaying,
    position,
    duration,
    shuffle,
    repeat,
    liked,
    notice,
    volume,
    setVolume,
    isLocal,
    webViewRef,
    playTrackAt,
    playTracks: (list, i = 0) => playTrackAt(i, list, true),
    addToQueue,
    appendRadio,
    togglePlay,
    seekTo,
    next,
    previous,
    toggleShuffle: () => setShuffle((s) => !s),
    cycleRepeat: () =>
      setRepeat((r) => (r === "off" ? "all" : r === "all" ? "one" : "off")),
    toggleLike: (id) =>
      setLiked((l) => {
        const next = !l[id];
        const t = queue.find((x) => x.id === id);
        if (t) {
          if (next) addToLikedPlaylist(t).catch(() => {});
          else removeFromLikedPlaylist(t).catch(() => {});
        }
        return { ...l, [id]: next };
      }),
    onYouTubeMessage,
  };

  return (
    <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>
  );
}
