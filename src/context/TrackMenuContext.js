import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  StyleSheet,
} from "react-native";

import Icon from "../components/Icon";

import { usePlayer } from "./PlayerContext";

import {
  flagNonMusic,
  getAllPlaylists,
  addTrackToPlaylist,
  createPlaylist,
  addToLikedPlaylist,
  updateTrackMeta,
  deleteTrack,
  getCoverFromInternet,
  getArtistFromInternet,
  triggerSearchRefresh,
} from "../services/search";

import { navigationRef } from "../navigationRef";

import { auth } from "../services/firebase";

import { COLORS } from "../theme";

const TrackMenuContext = createContext(null);

export const useTrackMenu = () => useContext(TrackMenuContext);

export function TrackMenuProvider({ children }) {
  const { addToQueue } = usePlayer();
  const [menu, setMenu] = useState(null); // { track, play }
  const [custom, setCustom] = useState(null); // { title, sub, actions: [{icon,label,danger,onPress}] }
  const [step, setStep] = useState("main"); // main | playlists | edit
  const [playlists, setPlaylists] = useState([]);
  const [newName, setNewName] = useState("");
  const [toast, setToast] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editArtist, setEditArtist] = useState("");
  const [editCover, setEditCover] = useState("");
  const [saving, setSaving] = useState(false);

  const open = useCallback((track, play, extraActions) => {
    setMenu({ track, play, extraActions: extraActions || [] });
    setStep("main");
  }, []);

  // Menu simple avec uniquement les actions fournies (ex. artiste)
  const openCustom = useCallback((c) => setCustom(c), []);
  const closeCustom = useCallback(() => setCustom(null), []);

  const close = useCallback(() => setMenu(null), []);

  const showToast = (t) => {
    setToast(t);
    setTimeout(() => setToast(""), 1800);
  };

  useEffect(() => {
    if (menu && step === "playlists") {
      getAllPlaylists().then(setPlaylists).catch(() => setPlaylists([]));
    }
  }, [menu, step]);

  const pickPlaylist = async (p) => {
    const ok = await addTrackToPlaylist(p.id, menu.track);
    showToast(ok ? `Ajouté à « ${p.name} »` : "Playlist introuvable");
    close();
  };

  const makePlaylist = async () => {
    const name = newName.trim();
    if (!name) return;
    const id = await createPlaylist(name);
    if (id) {
      await addTrackToPlaylist(id, menu.track);
      showToast(`Ajouté à « ${name} »`);
    }
    close();
  };

  const openEdit = () => {
    setEditTitle(menu.track.title || "");
    setEditArtist(menu.track.artist || "");
    const c = menu.track.cover;
    setEditCover(typeof c === "string" && c.startsWith("http") ? c : "");
    setStep("edit");
  };

  const saveEdit = async () => {
    if (saving) return;
    setSaving(true);
    const title = editTitle.trim();
    let artist = editArtist.trim();
    if (!artist && title) artist = (await getArtistFromInternet(title)) || "";
    let cover = editCover.trim();
    if (!cover && (title !== (menu.track.title || "") || artist !== (menu.track.artist || ""))) {
      // métadonnées modifiées : on tente de rafraîchir la pochette sur Internet
      cover = (await getCoverFromInternet(artist, title)) || "";
    }
    const ok = await updateTrackMeta(menu.track.id, { title, artist, cover });
    setSaving(false);
    showToast(ok ? "Morceau mis à jour" : "Échec de la mise à jour");
    if (ok) triggerSearchRefresh();
    close();
  };

  const items = [
    ...(menu?.extraActions || []).map((a) => ({
      ...a,
      onPress: () => {
        a.onPress();
        close();
      },
    })),
    {
      icon: "play",
      label: "Lire",
      onPress: () => {
        menu.play?.();
        close();
      },
    },
    ...(menu?.track?.artist
      ? [
          {
            icon: "person",
            label: `Voir l'artiste : ${menu.track.artist}`,
            onPress: () => {
              close();
              navigationRef.current?.navigate("Artist", {
                artist: menu.track.artist,
              });
            },
          },
        ]
      : []),
    {
      icon: "list",
      label: "Ajouter à la file d'attente",
      onPress: () => {
        addToQueue(menu.track);
        showToast("Ajouté à la file d'attente");
        close();
      },
    },
    {
      icon: "heart",
      label: "Ajouter aux titres likés",
      onPress: async () => {
        const ok = await addToLikedPlaylist(menu.track);
        showToast(ok ? "Ajouté aux titres likés ♥" : "Indisponible");
        close();
      },
    },
    {
      icon: "add",
      label: "Ajouter à une playlist…",
      onPress: () => setStep("playlists"),
    },
    ...(menu?.track?.type === "imported" &&
    menu.track.uploadedBy === auth.currentUser?.uid
      ? [
          {
            icon: "create",
            label: "Modifier (titre, artiste, pochette)…",
            onPress: openEdit,
          },
          {
            icon: "remove-circle",
            label: "Supprimer ce morceau importé",
            danger: true,
            onPress: async () => {
              const ok =
                typeof window !== "undefined"
                  ? window.confirm(
                      `Supprimer définitivement « ${menu.track.title} » ?`
                    )
                  : true;
              if (!ok) return;
              const done = await deleteTrack(menu.track.id);
              showToast(done ? "Morceau supprimé" : "Échec de la suppression");
              if (done) triggerSearchRefresh();
              close();
            },
          },
        ]
      : []),
    {
      icon: "close-circle",
      label: "Ce contenu n'est pas musical",
      danger: true,
      onPress: async () => {
        await flagNonMusic(
          menu.track.youtubeId || menu.track.id,
          menu.track.title,
          menu.track.artist
        );
        showToast("Masqué des résultats musicaux");
        close();
      },
    },
  ];

  return (
    <TrackMenuContext.Provider value={{ open, openCustom }}>
      {children}
      <Modal
        visible={!!custom}
        transparent
        animationType="fade"
        onRequestClose={closeCustom}
      >
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={(e) => {
            if (e.target === e.currentTarget) closeCustom();
          }}
        >
          <View style={styles.sheet}>
            {custom && (
              <>
                <Text style={styles.sheetTitle} numberOfLines={1}>
                  {custom.title}
                </Text>
                {!!custom.sub && (
                  <Text style={styles.sheetSub} numberOfLines={1}>
                    {custom.sub}
                  </Text>
                )}
                {(custom.actions || []).map((it) => (
                  <TouchableOpacity
                    key={it.label}
                    style={styles.row}
                    onPress={() => {
                      closeCustom();
                      it.onPress?.();
                    }}
                  >
                    <Icon
                      name={it.icon}
                      size={22}
                      color={it.danger ? "#f87171" : COLORS.text}
                    />
                    <Text
                      style={[styles.rowText, it.danger && { color: "#f87171" }]}
                    >
                      {it.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </>
            )}
          </View>
        </TouchableOpacity>
      </Modal>
      <Modal
        visible={!!menu}
        transparent
        animationType="fade"
        onRequestClose={close}
      >
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={(e) => {
            // Ne fermer que si le clic vise le fond, pas le contenu de la feuille
            if (e.target === e.currentTarget) close();
          }}
        >
          <View style={styles.sheet}>
            {menu && (
              <>
                <Text style={styles.sheetTitle} numberOfLines={1}>
                  {menu.track.title}
                </Text>
                <Text style={styles.sheetSub} numberOfLines={1}>
                  {menu.track.artist}
                </Text>
              </>
            )}

            {step === "main" &&
              items.map((it) => (
                <TouchableOpacity
                  key={it.label}
                  style={styles.row}
                  onPress={it.onPress}
                >
                  <Icon
                    name={it.icon}
                    size={22}
                    color={it.danger ? "#f87171" : COLORS.text}
                  />
                  <Text
                    style={[styles.rowText, it.danger && { color: "#f87171" }]}
                  >
                    {it.label}
                  </Text>
                </TouchableOpacity>
              ))}

            {step === "playlists" && (
              <>
                <TouchableOpacity
                  style={styles.row}
                  onPress={() => setStep("main")}
                >
                  <Icon name="chevron-back" size={22} color={COLORS.text} />
                  <Text style={styles.rowText}>Retour</Text>
                </TouchableOpacity>
                <ScrollView style={{ maxHeight: 220 }}>
                  {playlists.map((p) => (
                    <TouchableOpacity
                      key={p.id}
                      style={styles.row}
                      onPress={() => pickPlaylist(p)}
                    >
                      <Icon name="musical-notes" size={22} color={COLORS.text} />
                      <Text style={styles.rowText} numberOfLines={1}>
                        {p.name}
                        {p.shared ? " · partagée" : ""}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  {playlists.length === 0 && (
                    <Text style={styles.empty}>Aucune playlist pour l'instant</Text>
                  )}
                </ScrollView>
                <View style={styles.newRow}>
                  <TextInput
                    style={styles.newInput}
                    placeholder="Nouvelle playlist…"
                    placeholderTextColor={COLORS.subtext}
                    value={newName}
                    onChangeText={setNewName}
                    onSubmitEditing={makePlaylist}
                  />
                  <TouchableOpacity style={styles.newBtn} onPress={makePlaylist}>
                    <Text style={styles.newBtnText}>Créer</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {step === "edit" && (
              <>
                <TouchableOpacity
                  style={styles.row}
                  onPress={() => setStep("main")}
                >
                  <Icon name="chevron-back" size={22} color={COLORS.text} />
                  <Text style={styles.rowText}>Retour</Text>
                </TouchableOpacity>
                <Text style={styles.editLabel}>Titre</Text>
                <TextInput
                  style={styles.newInput}
                  placeholder="Titre"
                  placeholderTextColor={COLORS.subtext}
                  value={editTitle}
                  onChangeText={setEditTitle}
                />
                <Text style={styles.editLabel}>Artiste</Text>
                <TextInput
                  style={styles.newInput}
                  placeholder="Artiste"
                  placeholderTextColor={COLORS.subtext}
                  value={editArtist}
                  onChangeText={setEditArtist}
                />
                <Text style={styles.editLabel}>Pochette (URL, laisser vide pour garder/actualiser)</Text>
                <TextInput
                  style={styles.newInput}
                  placeholder="https://…"
                  placeholderTextColor={COLORS.subtext}
                  value={editCover}
                  onChangeText={setEditCover}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <TouchableOpacity
                  style={[styles.newBtn, { marginTop: 14, alignSelf: "stretch", paddingVertical: 12 }]}
                  onPress={saveEdit}
                  disabled={saving}
                >
                  <Text style={styles.newBtnText}>
                    {saving ? "Enregistrement…" : "Enregistrer"}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </TouchableOpacity>
        {toast ? (
          <View style={styles.toast}>
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        ) : null}
      </Modal>
    </TrackMenuContext.Provider>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#282828",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
    paddingBottom: 32,
  },
  sheetTitle: { color: COLORS.text, fontSize: 16, fontWeight: "800" },
  sheetSub: { color: COLORS.subtext, fontSize: 13, marginTop: 2, marginBottom: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingVertical: 13,
  },
  rowText: { color: COLORS.text, fontSize: 16, fontWeight: "600" },
  empty: { color: COLORS.subtext, fontSize: 14, paddingVertical: 10 },
  editLabel: { color: COLORS.subtext, fontSize: 12, marginTop: 10, marginBottom: 4 },
  newRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  newInput: {
    flex: 1,
    backgroundColor: "#3e3e3e",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: COLORS.text,
    fontSize: 14,
  },
  newBtn: {
    backgroundColor: COLORS.green,
    borderRadius: 8,
    paddingHorizontal: 16,
    justifyContent: "center",
  },
  newBtnText: { color: "#000", fontWeight: "800", fontSize: 14 },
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
