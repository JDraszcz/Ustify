import React, { useEffect, useRef, useState } from "react";

import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Switch,
  TextInput,
  Image,
  Platform,
} from "react-native";

import { parseAudioMetadata } from "../services/id3";

import Icon from "../components/Icon";

import {
  getSettings,
  saveSettings,
  uploadTrack,
  getCoverFromInternet,
  getArtistFromInternet,
} from "../services/search";

import { COLORS } from "../theme";

export default function SettingsScreen({ navigation }) {
  const [automix, setAutomix] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [pending, setPending] = useState([]); // {file,title,artist,coverBlob,coverPreview}
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(null); // {done, total} ou null
  const [toast, setToast] = useState("");
  const fileRef = useRef(null);
  const dirRef = useRef(null);
  const mobileRef = useRef(null);
  // Sur mobile (WebView Android / navigateur), showDirectoryPicker et
  // webkitdirectory ne sont pas supportés : on passe par un input file
  // classique qui ouvre l'explorateur de fichiers du système (SAF).
  const isMobileWeb =
    Platform.OS === "web" &&
    /Android|iPhone|iPad|iPod|Mobile/i.test(
      (typeof navigator !== "undefined" && navigator.userAgent) || ""
    );

  useEffect(() => {
    getSettings().then((s) => {
      setAutomix(s.automix !== false);
      setLoaded(true);
    });
  }, []);

  const toggleAutomix = (v) => {
    setAutomix(v);
    saveSettings({ automix: v });
  };

  const showToast = (t) => {
    setToast(t);
    setTimeout(() => setToast(""), 2500);
  };

  // Lecture des métadonnées (titre, artiste, pochette intégrée) d'un fichier audio
  const addFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) =>
      /audio|mp3|flac|ogg|wav|m4a|mp4/i.test(f.type || f.name)
    );
    for (const f of files) {
      let title = f.name.replace(/\.[^.]+$/, "");
      let artist = "";
      let coverBlob = null;
      let coverPreview = null;
      try {
        const meta = await parseAudioMetadata(f);
        if (meta.title) title = meta.title;
        if (meta.artist) artist = meta.artist;
        if (meta.coverBlob) {
          coverBlob = meta.coverBlob;
          coverPreview = URL.createObjectURL(coverBlob);
        }
      } catch (e) {
        // métadonnées illisibles : on garde le nom de fichier
      }
      // "Artiste - Titre.mp3" -> séparation
      if (!artist && title.includes(" - ")) {
        const [a, t] = title.split(" - ");
        artist = a.trim();
        title = t.trim();
      }
      // Artiste toujours inconnu : recherche sur Internet à partir du titre
      if (!artist) artist = (await getArtistFromInternet(title)) || "";
      setPending((cur) => [
        ...cur,
        { file: f, name: f.name, title, artist, coverBlob, coverPreview },
      ]);
    }
    if (files.length) showToast(`${files.length} fichier(s) ajouté(s)`);
  };

  const updatePending = (idx, patch) =>
    setPending((cur) => cur.map((p, i) => (i === idx ? { ...p, ...patch } : p)));

  const removePending = (idx) =>
    setPending((cur) => cur.filter((_, i) => i !== idx));

  // Auto-détection : demande l'autorisation d'accéder à un dossier de l'appareil
  // (File System Access API) puis scanne récursivement les fichiers audio.
  const AUDIO_EXT = /\.(mp3|m4a|wav|ogg|oga|flac|opus|aac|wma)$/i;
  const autoDetect = async () => {
    if (importing) return;
    if (isMobileWeb || Platform.OS !== "web" || !window.showDirectoryPicker) {
      // Repli mobile : explorateur de fichiers du système (sélection multiple)
      mobileRef.current && mobileRef.current.click();
      return;
    }
    let dirHandle;
    try {
      // Le navigateur demande à l'utilisateur l'autorisation de lire le dossier
      dirHandle = await window.showDirectoryPicker({ id: "ustify-music", mode: "read" });
    } catch (e) {
      return; // choix annulé
    }
    setImporting(true);
    setProgress({ done: 0, total: 0 });
    let ok = 0;
    let total = 0;
    const walk = async (dir, depth) => {
      if (depth > 6 || total >= 500) return;
      for await (const entry of dir.values()) {
        if (entry.kind === "file" && AUDIO_EXT.test(entry.name)) {
          total++;
          try {
            const file = await entry.getFile();
            let title = file.name.replace(/\.[^.]+$/, "");
            let artist = "";
            let coverBlob = null;
            let coverUrl = null;
            try {
              const meta = await parseAudioMetadata(file);
              if (meta.title) title = meta.title;
              if (meta.artist) artist = meta.artist;
              if (meta.coverBlob) coverBlob = meta.coverBlob;
            } catch (e) { /* non bloquant : on ignore */ }
            if (!artist && title.includes(" - ")) {
              const [a, t] = title.split(" - ");
              artist = a.trim();
              title = t.trim();
            }
            if (!artist) artist = (await getArtistFromInternet(title)) || "";
            if (!coverBlob) coverUrl = await getCoverFromInternet(artist, title);
            const r = await uploadTrack({ file, title, artist, coverBlob, coverUrl });
            if (r) ok++;
            setProgress({ done: total, total });
          } catch (e) { /* non bloquant : on ignore */ }
        } else if (entry.kind === "directory") {
          await walk(entry, depth + 1);
        }
      }
    };
    try {
      await walk(dirHandle, 0);
    } catch (e) { /* non bloquant : on ignore */ }
    setImporting(false);
    setProgress(null);
    showToast(
      total
        ? `${ok}/${total} musique(s) détectée(s) et importée(s)`
        : "Aucun fichier audio détecté dans ce dossier"
    );
  };

  const importAll = async () => {
    if (!pending.length || importing) return;
    setImporting(true);
    setProgress({ done: 0, total: pending.length });
    let ok = 0;
    for (let i = 0; i < pending.length; i++) {
      const p = pending[i];
      try {
        // si pas de pochette intégrée, on la cherche sur Internet
        let coverUrl = null;
        if (!p.coverBlob) coverUrl = await getCoverFromInternet(p.artist, p.title);
        if (!p.coverPreview && coverUrl) p.coverPreview = coverUrl;
        const r = await uploadTrack({
          file: p.file,
          title: p.title,
          artist: p.artist,
          coverBlob: p.coverBlob,
          coverUrl,
        });
        if (r) ok++;
      } catch (e) { /* non bloquant : on ignore */ }
      setProgress({ done: i + 1, total: pending.length });
    }
    setPending([]);
    setImporting(false);
    setProgress(null);
    showToast(ok ? `${ok} musique(s) importée(s) sur le serveur` : "Échec de l'import");
  };

  return (
    <View style={styles.outer}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.back}
            onPress={() => navigation.goBack()}
          >
            <Icon name="chevron-back" size={26} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.title}>Paramètres</Text>
        </View>

        <Text style={styles.sectionTitle}>Lecture</Text>

        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Automix</Text>
            <Text style={styles.rowSub}>
              Transitions en fondu entre les musiques et enchaînement automatique
              sur des titres du même genre en fin de file
            </Text>
          </View>
          <Switch
            value={automix}
            onValueChange={toggleAutomix}
            trackColor={{ false: "#3e3e3e", true: "rgba(30,215,96,0.4)" }}
            thumbColor={automix ? COLORS.green : "#b3b3b3"}
            disabled={!loaded}
          />
        </View>

        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Préchargement de la file</Text>
            <Text style={styles.rowSub}>
              Les 3 prochains titres de la file d'attente sont préchargés en
              arrière-plan pour supprimer la latence de démarrage
            </Text>
          </View>
          <Icon name="play-circle" size={24} color={COLORS.green} />
        </View>

        <Text style={styles.sectionTitle}>Mes dossiers de musique</Text>
        <Text style={styles.sub}>
          Ajoute des fichiers audio ou un dossier complet. Le titre, l'artiste
          et la pochette sont lus automatiquement (pochette cherchée sur
          Internet si absente), modifiables ci-dessous, puis envoyés sur le
          serveur : disponibles à distance pour tous les utilisateurs.
        </Text>
        <View style={styles.importBtns}>
          <TouchableOpacity
            style={styles.importBtn}
            onPress={() => fileRef.current && fileRef.current.click()}
          >
            <Icon name="add" size={18} color="#000" />
            <Text style={styles.importBtnText}>Fichiers audio</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.importBtn, styles.importBtnGhost]}
            onPress={() =>
              isMobileWeb
                ? mobileRef.current && mobileRef.current.click()
                : dirRef.current && dirRef.current.click()
            }
          >
            <Icon name="folder" size={18} color={COLORS.green} />
            <Text style={[styles.importBtnText, { color: COLORS.green }]}>
              Dossier
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.importBtn, styles.importBtnGhost]}
            onPress={autoDetect}
            disabled={importing}
          >
            <Icon name="search" size={18} color={COLORS.green} />
            <Text style={[styles.importBtnText, { color: COLORS.green }]}>
              {importing ? "Détection…" : "Auto-détecter mes musiques"}
            </Text>
          </TouchableOpacity>
        </View>

        {importing && progress && (
          <View style={styles.progressWrap}>
            <Text style={styles.progressText}>
              Import en cours… {progress.done}/{progress.total || "?"}
            </Text>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${
                      progress.total > 0
                        ? Math.min(100, Math.round((progress.done / progress.total) * 100))
                        : 100
                    }%`,
                  },
                ]}
              />
            </View>
          </View>
        )}

        {Platform.OS === "web" && (
          <>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept="audio/*"
              style={{ display: "none" }}
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <input
              ref={dirRef}
              type="file"
              multiple
              accept="audio/*"
              {...{ webkitdirectory: "true" }}
              style={{ display: "none" }}
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
            />
            {/* Mobile : explorateur de fichiers du système (sélection multiple) */}
            <input
              ref={mobileRef}
              type="file"
              multiple
              accept="audio/*"
              style={{ display: "none" }}
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </>
        )}

        {pending.map((p, i) => (
          <View key={i} style={styles.trackCard}>
            <View style={styles.trackRow}>
              {p.coverPreview ? (
                <Image source={{ uri: p.coverPreview }} style={styles.cover} />
              ) : (
                <View style={[styles.cover, styles.coverPh]}>
                  <Icon name="musical-notes" size={22} color={COLORS.subtext} />
                </View>
              )}
              <View style={{ flex: 1, gap: 6 }}>
                <TextInput
                  style={styles.miniInput}
                  placeholder="Titre"
                  placeholderTextColor={COLORS.subtext}
                  value={p.title}
                  onChangeText={(t) => updatePending(i, { title: t })}
                />
                <TextInput
                  style={styles.miniInput}
                  placeholder="Artiste"
                  placeholderTextColor={COLORS.subtext}
                  value={p.artist}
                  onChangeText={(t) => updatePending(i, { artist: t })}
                />
              </View>
              <TouchableOpacity onPress={() => removePending(i)} style={styles.delBtn}>
                <Icon name="close-circle" size={22} color="#f87171" />
              </TouchableOpacity>
            </View>
            <Text style={styles.fileName} numberOfLines={1}>
              {p.name}
            </Text>
          </View>
        ))}

        {pending.length > 0 && (
          <TouchableOpacity
            style={styles.saveAllBtn}
            onPress={importAll}
            disabled={importing}
          >
            <Text style={styles.saveAllText}>
              {importing
                ? "Import en cours…"
                : `Importer ${pending.length} musique(s) sur le serveur`}
            </Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      {toast ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: COLORS.bg },
  container: { width: "100%", maxWidth: 640, alignSelf: "center", flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 60,
    paddingBottom: 12,
  },
  back: { padding: 6 },
  title: { color: COLORS.text, fontSize: 28, fontWeight: "800" },
  sectionTitle: {
    color: COLORS.subtext,
    fontSize: 13,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1,
    paddingHorizontal: 16,
    marginTop: 20,
    marginBottom: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginHorizontal: 16,
    marginTop: 8,
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: 14,
  },
  rowTitle: { color: COLORS.text, fontSize: 16, fontWeight: "700" },
  rowSub: { color: COLORS.subtext, fontSize: 13, marginTop: 4, lineHeight: 18 },
  sub: { color: COLORS.subtext, fontSize: 13, paddingHorizontal: 16, lineHeight: 18, marginTop: 4 },
  importBtns: { flexDirection: "row", gap: 10, paddingHorizontal: 16, marginTop: 12 },
  importBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.green,
    borderRadius: 500,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  importBtnGhost: { backgroundColor: "rgba(30,215,96,0.12)" },
  importBtnText: { color: "#000", fontWeight: "800", fontSize: 14 },
  trackCard: {
    marginHorizontal: 16,
    marginTop: 10,
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: 10,
  },
  trackRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  cover: { width: 48, height: 48, borderRadius: 6, backgroundColor: COLORS.input },
  coverPh: { alignItems: "center", justifyContent: "center" },
  miniInput: {
    backgroundColor: COLORS.input,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: COLORS.text,
    fontSize: 14,
  },
  delBtn: { padding: 4 },
  fileName: { color: COLORS.subtext, fontSize: 11, marginTop: 6 },
  saveAllBtn: {
    marginHorizontal: 16,
    marginTop: 14,
    backgroundColor: COLORS.green,
    borderRadius: 500,
    paddingVertical: 13,
    alignItems: "center",
  },
  saveAllText: { color: "#000", fontWeight: "800", fontSize: 15 },
  progressWrap: { marginTop: 14 },
  progressText: { color: COLORS.subtext, fontSize: 13, marginBottom: 6 },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: "#2a2a2a",
    overflow: "hidden",
  },
  progressFill: { height: "100%", borderRadius: 4, backgroundColor: COLORS.green },
  toast: {
    position: "absolute",
    bottom: 110,
    left: 24,
    right: 24,
    backgroundColor: "#fff",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  toastText: { color: "#000", fontWeight: "700", fontSize: 14 },
});
