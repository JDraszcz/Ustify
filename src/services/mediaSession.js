import { Platform } from "react-native";

// Media Session (web) + pont vers la coquille native de l'APK :
// - contrôles de l'écran verrouillé / barre de notification (boutons play/pause/next/prev)
// - la lecture continue quand l'onglet passe en arrière-plan ou l'écran s'éteint
//   (l'élément audio n'est pas mis en pause par le navigateur)
// - l'APK appelle window.__ustifyCmd(...) depuis sa notification média native

let cmdRef = null;

export function setupMediaSession(getCmd) {
  if (Platform.OS !== "web" || typeof window === "undefined") return;
  cmdRef = getCmd;

  // Commandes envoyées par le natif (notification Android de l'APK)
  window.__ustifyCmd = (c) => {
    const cmd = cmdRef && cmdRef();
    if (!cmd) return;
    if (c === "play") cmd.play();
    else if (c === "pause") cmd.pause();
    else if (c === "next") cmd.next();
    else if (c === "prev") cmd.previous();
    else if (c === "seekback") cmd.seekBy(-10);
    else if (c === "seekfwd") cmd.seekBy(10);
  };

  if ("mediaSession" in navigator) {
    const safe = (name, fn) => {
      try {
        navigator.mediaSession.setActionHandler(name, fn);
      } catch (e) { /* non bloquant : on ignore */ }
    };
    safe("play", () => window.__ustifyCmd("play"));
    safe("pause", () => window.__ustifyCmd("pause"));
    safe("nexttrack", () => window.__ustifyCmd("next"));
    safe("previoustrack", () => window.__ustifyCmd("prev"));
    safe("seekbackward", () => window.__ustifyCmd("seekback"));
    safe("seekforward", () => window.__ustifyCmd("seekfwd"));
    safe("stop", () => window.__ustifyCmd("pause"));
  }
}

export function updateMediaSession(track, isPlaying) {
  if (Platform.OS !== "web" || typeof navigator === "undefined") return;
  // Nom du morceau dans le titre de l'onglet du navigateur
  try {
    if (typeof document !== "undefined") {
      document.title =
        track && track.title
          ? `${track.title}${track.artist ? " • " + track.artist : ""}${isPlaying ? " ▶" : ""} — Ustify`
          : "Ustify";
    }
  } catch (e) { /* non bloquant : on ignore */ }
  if (!("mediaSession" in navigator)) return;
  try {
    if (track) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title || "Ustify",
        artist: track.artist || "",
        album: "Ustify",
        artwork: track.cover ? [{ src: track.cover, sizes: "512x512" }] : [],
      });
    }
    navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";
  } catch (e) { /* non bloquant : on ignore */ }
}

// Informe la coquille Android (si présente) de l'état de lecture pour sa
// notification média foreground (service de lecture en arrière-plan).
export function notifyNativeBridge(track, isPlaying, durationMs) {
  if (Platform.OS !== "web" || typeof window === "undefined") return;
  const b = window.UstifyBridge;
  if (!b) return;
  try {
    if (isPlaying) {
      b.onPlay();
      if (track)
        b.onTrack(
          String(track.title || ""),
          String(track.artist || ""),
          Math.round(durationMs || (track.duration || 0) * 1000 || 0),
          String(track.cover || "")
        );
    } else {
      b.onPause();
    }
  } catch (e) { /* non bloquant : on ignore */ }
}
