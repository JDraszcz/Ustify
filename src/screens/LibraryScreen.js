import React, { useEffect, useState } from "react";

import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  StyleSheet,
  Modal,
  TextInput,
  Platform,
} from "react-native";

import Icon from "../components/Icon";

import Logo from "../components/Logo";

import MenuButton from "../components/MenuButton";

import {
  getAllPlaylists,
  createPlaylist,
  makePlaylistShared,
  joinSharedPlaylist,
  ensureImportPlaylist,
} from "../services/search";

import { COLORS } from "../theme";

export default function LibraryScreen({ navigation }) {
  const [playlists, setPlaylists] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [shareFor, setShareFor] = useState(null); // { playlist, code }
  const [toast, setToast] = useState("");

  const refresh = () => {
    getAllPlaylists()
      .then((list) => {
        setPlaylists(list);
        // Playlist automatique si aucune playlist et musiques importées par l'utilisateur
        if (!list.length) {
          ensureImportPlaylist().then((id) => {
            if (id) getAllPlaylists().then(setPlaylists).catch(() => {});
          });
        }
      })
      .catch(() => setPlaylists([]));
  };

  useEffect(() => {
    refresh();
    const unsub = navigation.addListener("focus", refresh);
    return unsub;
  }, [navigation]);

  const showToast = (t) => {
    setToast(t);
    setTimeout(() => setToast(""), 2000);
  };

  const submitCreate = async () => {
    const name = newName.trim();
    if (!name) return;
    const id = await createPlaylist(name);
    setNewName("");
    setCreateOpen(false);
    if (id) {
      showToast(`Playlist « ${name} » créée`);
      refresh();
    }
  };

  const submitJoin = async () => {
    const code = joinCode.trim();
    if (!code) return;
    const p = await joinSharedPlaylist(code);
    setJoinCode("");
    if (p) {
      showToast(`Rejoint « ${p.name} »`);
      refresh();
      navigation.navigate("Playlist", { playlist: p });
    } else {
      showToast("Code de partage invalide");
    }
  };

  const share = async (p) => {
    const code = await makePlaylistShared(p.id, p.shareCode);
    if (code) {
      setShareFor({ playlist: p, code });
      refresh();
    }
  };

  const copyCode = () => {
    if (!shareFor) return;
    try {
      if (Platform.OS === "web" && navigator.clipboard) {
        navigator.clipboard.writeText(shareFor.code);
      }
      showToast("Code copié !");
    } catch (e) { /* non bloquant : on ignore */ }
  };

  return (
    <View style={styles.outer}>
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 24 }}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.navigate("Login")}>
          <Logo size={32} />
        </TouchableOpacity>
        <Text style={styles.title}>Bibliothèque</Text>
        <View style={{ flex: 1 }} />
        <MenuButton />
      </View>

      <View style={styles.subHeader}>
        <Icon name="search" size={18} color={COLORS.subtext} />
        <Text style={styles.sortText}>Récents</Text>
      </View>

      <Text style={styles.sectionTitle}>Playlists</Text>
      {playlists.map((p) => (
        <View key={p.id} style={styles.playlistRow}>
          <TouchableOpacity
            style={{ flex: 1, flexDirection: "row", alignItems: "center" }}
            onPress={() => navigation.navigate("Playlist", { playlist: p })}
          >
            <Image source={{ uri: p.cover }} style={styles.playlistCover} />
            <View style={{ flex: 1 }}>
              <Text style={styles.playlistName}>{p.name}</Text>
              <Text style={styles.playlistSub}>
                Playlist · {(p.tracks || []).length} titres
                {p.shared ? " · Partagée" : ""}
                {p.joined ? " · Rejointe" : ""}
              </Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity style={styles.shareBtn} onPress={() => share(p)}>
            <Icon name="share-outline" size={20} color={p.shared ? COLORS.green : "#b3b3b3"} />
          </TouchableOpacity>
        </View>
      ))}
      {playlists.length === 0 && (
        <Text style={styles.empty}>Pas de playlist</Text>
      )}

      <TouchableOpacity style={styles.actionRow} onPress={() => setCreateOpen(true)}>
        <Icon name="add" size={20} color={COLORS.green} />
        <Text style={styles.actionText}>Nouvelle playlist</Text>
      </TouchableOpacity>

      <View style={styles.joinRow}>
        <TextInput
          style={styles.joinInput}
          placeholder="Code de playlist partagée"
          placeholderTextColor={COLORS.subtext}
          value={joinCode}
          onChangeText={setJoinCode}
          autoCapitalize="characters"
          autoCorrect={false}
        />
        <TouchableOpacity style={styles.joinBtn} onPress={submitJoin}>
          <Text style={styles.joinBtnText}>Rejoindre</Text>
        </TouchableOpacity>
      </View>

      </ScrollView>

      <Modal visible={createOpen} transparent animationType="fade" onRequestClose={() => setCreateOpen(false)}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={() => setCreateOpen(false)}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Nouvelle playlist</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Nom de la playlist"
              placeholderTextColor={COLORS.subtext}
              value={newName}
              onChangeText={setNewName}
              autoFocus
              onSubmitEditing={submitCreate}
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.modalCancel} onPress={() => setCreateOpen(false)}>
                <Text style={styles.modalCancelText}>Annuler</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalOk} onPress={submitCreate}>
                <Text style={styles.modalOkText}>Créer</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal visible={!!shareFor} transparent animationType="fade" onRequestClose={() => setShareFor(null)}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={() => setShareFor(null)}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Playlist partagée</Text>
            <Text style={styles.modalSub}>
              Donne ce code à tes amis pour qu'ils rejoignent « {shareFor?.playlist?.name} » :
            </Text>
            <Text style={styles.codeText}>{shareFor?.code}</Text>
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.modalCancel} onPress={() => setShareFor(null)}>
                <Text style={styles.modalCancelText}>Fermer</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalOk} onPress={copyCode}>
                <Text style={styles.modalOkText}>Copier le code</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      {toast ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: "#121212", alignItems: "center" },
  container: { width: "100%", maxWidth: 860, backgroundColor: "#121212" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 60,
    paddingBottom: 12,
  },
  title: {
    color: COLORS.text,
    fontSize: 28,
    fontWeight: "800",
  },
  subHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  sortText: { color: COLORS.subtext, fontSize: 14, fontWeight: "600" },
  sectionTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "700",
    paddingHorizontal: 16,
    marginTop: 20,
    marginBottom: 8,
  },
  playlistRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 16,
    gap: 8,
  },
  playlistCover: {
    width: 56,
    height: 56,
    borderRadius: 6,
    backgroundColor: "#282828",
  },
  playlistName: { color: "#fff", fontSize: 16, fontWeight: "600", marginLeft: 12 },
  playlistSub: { color: "#b3b3b3", fontSize: 13, marginLeft: 12, marginTop: 2 },
  shareBtn: { padding: 8 },
  empty: { color: COLORS.subtext, fontSize: 14, paddingHorizontal: 16, paddingVertical: 8 },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 16,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: "rgba(30,215,96,0.12)",
    borderRadius: 8,
  },
  actionText: { color: COLORS.green, fontWeight: "700", fontSize: 15 },
  joinRow: {
    flexDirection: "row",
    gap: 8,
    marginHorizontal: 16,
    marginTop: 10,
  },
  joinInput: {
    flex: 1,
    backgroundColor: "#282828",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: COLORS.text,
    fontSize: 14,
    letterSpacing: 2,
  },
  joinBtn: {
    backgroundColor: COLORS.green,
    borderRadius: 8,
    paddingHorizontal: 16,
    justifyContent: "center",
  },
  joinBtnText: { color: "#000", fontWeight: "800", fontSize: 14 },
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
  modalSub: { color: COLORS.subtext, fontSize: 14, marginTop: 8 },
  modalInput: {
    backgroundColor: "#3e3e3e",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: COLORS.text,
    fontSize: 15,
    marginTop: 14,
  },
  codeText: {
    color: COLORS.green,
    fontSize: 28,
    fontWeight: "900",
    letterSpacing: 6,
    textAlign: "center",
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
