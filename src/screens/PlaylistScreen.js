import React, { useEffect, useRef, useState } from "react";

import {
  View,
  Text,
  ScrollView,
  Image,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TextInput,
  Platform,
} from "react-native";

import { LinearGradient } from "expo-linear-gradient";

import Icon from "../components/Icon";

import { TRACKS } from "../data/tracks";

import TrackRow from "../components/TrackRow";

import { usePlayer } from "../context/PlayerContext";

import {
  removeTrackFromPlaylist,
  renamePlaylist,
  updatePlaylistCover,
  prefetchTracks,
} from "../services/search";

import { COLORS } from "../theme";

// Sélection déterministe des titres d'une playlist à partir de son id (repli)
function playlistTracks(playlist) {
  let h = 0;
  for (const c of playlist.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const rot = h % TRACKS.length;
  const shuffled = [...TRACKS.slice(rot), ...TRACKS.slice(0, rot)];
  return shuffled.slice(0, Math.min(TRACKS.length, playlist.count || 8));
}

export default function PlaylistScreen({ route, navigation }) {
  const playlist = route.params?.playlist;
  const { playTracks } = usePlayer();

  const [tracks, setTracks] = useState(() =>
    playlist && Array.isArray(playlist.tracks) && playlist.tracks.length > 0
      ? playlist.tracks
      : playlist
      ? playlistTracks(playlist)
      : []
  );

  // Préchargement : les 3 premiers morceaux de la playlist sont prêts
  // avant même de lancer la lecture
  useEffect(() => {
    prefetchTracks(tracks, 3);
  }, [tracks]);

  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [coverToast, setCoverToast] = useState("");
  const coverInputRef = useRef(null);

  // Pochette personnalisée : image -> canvas 300x300 -> dataURL -> Firestore
  const onCoverFile = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = async () => {
        const c = document.createElement("canvas");
        c.width = 300;
        c.height = 300;
        const ctx = c.getContext("2d");
        const s = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 300, 300);
        const dataUrl = c.toDataURL("image/jpeg", 0.85);
        const ok = await updatePlaylistCover(playlist.id, dataUrl);
        if (ok) {
          navigation.setParams({ playlist: { ...playlist, cover: dataUrl } });
          setCoverToast("Pochette mise à jour");
          setTimeout(() => setCoverToast(""), 2000);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(f);
    e.target.value = "";
  };

  const removeTrack = (t) => {
    setTracks((cur) => cur.filter((x) => x.id !== t.id));
    if (playlist?.id) removeTrackFromPlaylist(playlist.id, t).catch(() => {});
  };

  const submitRename = async () => {
    const name = renameValue.trim();
    if (!name || !playlist?.id) return;
    const ok = await renamePlaylist(playlist.id, name);
    if (ok) {
      navigation.setParams({ playlist: { ...playlist, name } });
    }
    setRenameOpen(false);
  };

  const extraMenuActions = (t) => [
    {
      icon: "remove-circle",
      label: "Retirer de la playlist",
      danger: true,
      onPress: () => {
        removeTrack(t);
      },
    },
  ];

  if (!playlist) return null;

  return (
    <View style={styles.outer}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        <LinearGradient
          colors={["#3a3a3a", COLORS.bg]}
          style={styles.hero}
        >
          <TouchableOpacity
            style={styles.back}
            onPress={() => navigation.goBack()}
          >
            <Icon name="chevron-back" size={26} color="#fff" />
          </TouchableOpacity>
          <View>
            <Image source={{ uri: playlist.cover }} style={styles.cover} />
            <TouchableOpacity
              style={styles.coverEdit}
              onPress={() =>
                Platform.OS === "web" && coverInputRef.current?.click()
              }
            >
              <Icon name="create" size={16} color="#fff" />
            </TouchableOpacity>
            {Platform.OS === "web" && (
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={onCoverFile}
              />
            )}
          </View>
          {coverToast ? (
            <Text style={styles.coverToast}>{coverToast}</Text>
          ) : null}
          <Text style={styles.kind}>Playlist</Text>
          <View style={styles.nameRow}>
            <Text style={styles.name}>{playlist.name}</Text>
            <TouchableOpacity
              style={styles.renameBtn}
              onPress={() => {
                setRenameValue(playlist.name);
                setRenameOpen(true);
              }}
            >
              <Icon name="create" size={18} color={COLORS.subtext} />
            </TouchableOpacity>
          </View>
          <Text style={styles.sub}>
            Playlist · {tracks.length} titres
            {playlist.shared ? " · Partagée" : ""}
            {playlist.joined ? " · Rejointe" : ""}
          </Text>
          {playlist.shared && playlist.shareCode ? (
            <View style={styles.codeChip}>
              <Icon name="share-outline" size={14} color={COLORS.green} />
              <Text style={styles.codeChipText}>Code : {playlist.shareCode}</Text>
            </View>
          ) : null}
          <TouchableOpacity
            style={styles.playAll}
            onPress={() => {
              playTracks(tracks, 0);
              navigation.navigate("NowPlaying");
            }}
          >
            <Icon name="play" size={22} color="#000" />
          </TouchableOpacity>
        </LinearGradient>

        {tracks.map((t, i) => (
          <TrackRow
            key={t.id}
            track={t}
            queue={tracks}
            index={i}
            extraMenuActions={extraMenuActions(t)}
          />
        ))}
      </ScrollView>

      <Modal visible={renameOpen} transparent animationType="fade" onRequestClose={() => setRenameOpen(false)}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={() => setRenameOpen(false)}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Renommer la playlist</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Nom de la playlist"
              placeholderTextColor={COLORS.subtext}
              value={renameValue}
              onChangeText={setRenameValue}
              autoFocus
              onSubmitEditing={submitRename}
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.modalCancel} onPress={() => setRenameOpen(false)}>
                <Text style={styles.modalCancelText}>Annuler</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalOk} onPress={submitRename}>
                <Text style={styles.modalOkText}>Renommer</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: COLORS.bg },
  container: { width: "100%", flex: 1 },
  hero: {
    paddingTop: 56,
    paddingBottom: 20,
    paddingHorizontal: 16,
  },
  back: { position: "absolute", top: 48, left: 12, zIndex: 2, padding: 6 },
  cover: {
    width: 180,
    height: 180,
    borderRadius: 8,
    marginTop: 24,
    backgroundColor: COLORS.card,
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 16,
  },
  kind: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginTop: 18,
  },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  name: {
    color: COLORS.text,
    fontSize: 30,
    fontWeight: "900",
    marginTop: 4,
    flexShrink: 1,
  },
  renameBtn: { padding: 6, marginTop: 4 },
  coverEdit: {
    position: "absolute",
    right: 8,
    bottom: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.65)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
  coverToast: { color: COLORS.green, fontSize: 13, fontWeight: "700", marginTop: 8 },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    alignItems: "center",
    justifyContent: "center",
  },
  modalCard: {
    width: "86%",
    maxWidth: 360,
    backgroundColor: "#282828",
    borderRadius: 16,
    padding: 20,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: "800" },
  modalInput: {
    backgroundColor: "#3e3e3e",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: COLORS.text,
    fontSize: 15,
    marginTop: 14,
  },
  modalBtns: { flexDirection: "row", justifyContent: "flex-end", gap: 12, marginTop: 18 },
  modalCancel: { paddingVertical: 10, paddingHorizontal: 14 },
  modalCancelText: { color: COLORS.subtext, fontWeight: "700", fontSize: 14 },
  modalOk: {
    backgroundColor: COLORS.green,
    borderRadius: 500,
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  modalOkText: { color: "#000", fontWeight: "800", fontSize: 14 },
  sub: { color: COLORS.subtext, fontSize: 14, marginTop: 6 },
  codeChip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    marginTop: 10,
    backgroundColor: "rgba(30,215,96,0.14)",
    borderRadius: 500,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  codeChipText: { color: COLORS.green, fontWeight: "700", fontSize: 13, letterSpacing: 2 },
  playAll: {
    position: "absolute",
    right: 20,
    bottom: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.green,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 12,
  },
});
