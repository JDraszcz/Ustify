import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  Image,
  Platform,
  StyleSheet,
  Modal,
} from "react-native";
import Icon from "../components/Icon";
import { TRACKS } from "../data/tracks";
import TrackRow from "../components/TrackRow";
import MenuButton from "../components/MenuButton";
import Pressable from "../components/Pressable";
import { usePlayer } from "../context/PlayerContext";

import { useTrackMenu } from "../context/TrackMenuContext";
import {
  searchYouTube,
  prefetchYouTubeStreams,
  onSearchRefresh,
  getAllPlaylists,
  getSearchHistory,
  addSearchHistory,
  getSharedTracks,
  searchUsers,
  flagArtist,
  getFlags,
} from "../services/search";
import { COLORS } from "../theme";

const CATEGORIES = [
  { name: "Pop", color: "#8d67ab", cover: "https://picsum.photos/seed/pop/200/200" },
  { name: "Hip-Hop", color: "#1ed760", cover: "https://picsum.photos/seed/hiphop/200/200" },
  { name: "Rock", color: "#e13300", cover: "https://picsum.photos/seed/rock/200/200" },
  { name: "Électro", color: "#148aee", cover: "https://picsum.photos/seed/electro/200/200" },
  { name: "Jazz", color: "#d4a017", cover: "https://picsum.photos/seed/jazz/200/200" },
  { name: "Français", color: "#e05d9d", cover: "https://picsum.photos/seed/french/200/200" },
];

export default function SearchScreen({ navigation }) {
  const [query, setQuery] = useState("");
  const [recents, setRecents] = useState([]);
  const [ytResults, setYtResults] = useState([]);
  const [ytLoading, setYtLoading] = useState(false);
  const [ytIframe, setYtIframe] = useState(false);
  const { playYouTubeItem, playTrackAt, appendRadio } = usePlayer();

  // Joue un résultat YouTube avec TOUTE la liste de résultats comme file :
  // la lecture automatique enchaîne alors sur le résultat suivant.
  const playYtResult = (v) => {
    const list = ytResults.map((r) => ({
      id: `yt-${r.id}`,
      title: r.title,
      artist: r.channel,
      cover: r.cover,
      duration: r.lengthSeconds || 0,
      downloaded: false,
      youtubeId: r.id,
    }));
    const i = ytResults.findIndex((r) => r.id === v.id);
    playTrackAt(i < 0 ? 0 : i, list, true);
    // La file d'attente continue avec des morceaux similaires (radio),
    // pas seulement avec les résultats de la recherche
    appendRadio({ id: `yt-${v.id}`, title: v.title, artist: v.channel, youtubeId: v.id });
  };
  const { open: openTrackMenu, openCustom } = useTrackMenu();
  // Recherche insensible aux accents : « annees » doit trouver « Années 80 »
  const stripAccents = (s) =>
    (s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
  const q = stripAccents(query);
  const [refreshTick, setRefreshTick] = useState(0);
  const [flagChannels, setFlagChannels] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [sharedTracks, setSharedTracks] = useState([]);
  const [users, setUsers] = useState([]);
  const [userView, setUserView] = useState(null);

  // Historique des 5 dernières recherches, synchronisé avec le compte Firestore
  useEffect(() => {
    getSearchHistory().then(setRecents).catch(() => setRecents([]));
    const unsub = navigation.addListener("focus", () => {
      getSearchHistory().then(setRecents).catch(() => {});
    });
    return unsub;
  }, [navigation]);

  // Quand un contenu est supprimé (signalé non musical), la recherche se refait
  useEffect(() => onSearchRefresh(() => setRefreshTick((t) => t + 1)), []);
  
  // Chaînes (artistes) masquées : retirées de la catégorie Artistes
  useEffect(() => {
    getFlags()
      .then((f) => setFlagChannels([...f.channels]))
      .catch(() => {});
  }, [refreshTick]);

  useEffect(() => {
    getAllPlaylists().then(setPlaylists).catch(() => setPlaylists([]));
    getSharedTracks().then(setSharedTracks).catch(() => setSharedTracks([]));
  }, []);

  // Garde-fou : ignore les réponses de recherche périmées (une recherche
  // plus ancienne ne doit jamais écraser les résultats de la plus récente)
  const searchReqId = useRef(0);
  useEffect(() => {
    if (!q) {
      searchReqId.current += 1;
      setYtResults([]);
      setYtIframe(false);
      return;
    }
    const myId = ++searchReqId.current;
    setYtLoading(true);
    setYtIframe(false);
    const t = setTimeout(async () => {
      try {
        const results = await searchYouTube(query.trim());
        if (myId !== searchReqId.current) return; // réponse périmée : ignorée
        setYtResults(results.slice(0, 12));
        // Préchauffe les flux des premiers résultats pour une lecture instantanée
        prefetchYouTubeStreams(results);
      } catch (e) {
        if (myId !== searchReqId.current) return;
        setYtResults([]);
      } finally {
        if (myId === searchReqId.current) setYtLoading(false);
      }
      // Recherche de comptes utilisateurs en parallèle
      if (myId === searchReqId.current)
        searchUsers(query.trim()).then(setUsers).catch(() => setUsers([]));
    }, 350);
    return () => clearTimeout(t);
  }, [q, refreshTick]);

  const allTracks = useMemo(() => [...sharedTracks, ...TRACKS], [sharedTracks]);

  const results = useMemo(() => {
    if (!q) return { tracks: [], playlists: [], artists: [] };
    const localArtists = [...new Set(TRACKS.map((t) => t.artist))].filter((a) =>
      stripAccents(a).includes(q)
    );
    // Artistes = chaînes YouTube des résultats + artistes locaux
    const ytArtists = [
      ...new Set(ytResults.map((v) => v.channel).filter(Boolean)),
    ].filter((a) => stripAccents(a).includes(q));
    const hidden = new Set(flagChannels);
    const norm = (a) => stripAccents(a);
    return {
      tracks: allTracks.filter(
        (t) =>
          stripAccents(t.title).includes(q) || stripAccents(t.artist).includes(q)
      ),
      playlists: playlists.filter((p) => stripAccents(p.name).includes(q)),
      artists: [...new Set([...localArtists, ...ytArtists])]
        .filter((a) => !hidden.has(norm(a)))
        .slice(0, 8),
    };
  }, [q, playlists, allTracks, ytResults, flagChannels]);

  const submit = () => {
    const clean = query.trim();
    if (clean && !recents.includes(clean)) {
      addSearchHistory(clean).then((next) => next.length && setRecents(next));
    }
  };

  const hasResults =
    results.tracks.length +
      results.playlists.length +
      results.artists.length +
      users.length +
      ytResults.length >
    0;

  return (
    <View style={styles.outer}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.titleRow}>
          <Text style={styles.title}>Rechercher</Text>
          <MenuButton />
        </View>

        <View style={styles.searchBox}>
          <Icon name="search" size={20} color={COLORS.subtext} />
          <TextInput
            style={styles.input}
            placeholder="Que voulez-vous écouter ?"
            placeholderTextColor={COLORS.subtext}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={submit}
            returnKeyType="search"
            autoCorrect={false}
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery("")}>
              <Icon name="close-circle" size={20} color={COLORS.subtext} />
            </TouchableOpacity>
          )}
        </View>

        {q.length === 0 ? (
          <View>
            {recents.length > 0 && (
              <View>
                <Text style={styles.sectionTitle}>Recherches récentes</Text>
                <View style={styles.recents}>
                  {recents.map((r) => (
                    <Pressable
                      key={r}
                      style={styles.recentChip}
                      onPress={() => setQuery(r)}
                    >
                      <Icon name="time-outline" size={14} color={COLORS.subtext} />
                      <Text style={styles.recentText}>{r}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
            <Text style={styles.sectionTitle}>Parcourir tout</Text>
            <View style={styles.categories}>
              {CATEGORIES.map((c) => (
                <TouchableOpacity
                  key={c.name}
                  style={[styles.category, { backgroundColor: c.color }]}
                  onPress={() => setQuery(c.name)}
                >
                  <Text style={styles.categoryName}>{c.name}</Text>
                  <Image source={{ uri: c.cover }} style={styles.categoryCover} />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : (
          <View>
            {!hasResults && (
              <Text style={styles.noResult}>
                Aucun résultat local pour « {query.trim()} » — voir les résultats
                YouTube ci-dessous
              </Text>
            )}
            {results.tracks.length > 0 && (
              <View>
                <Text style={styles.sectionTitle}>Titres</Text>
                {results.tracks.map((t) => {
                  const i = allTracks.findIndex((x) => x.id === t.id);
                  return <TrackRow key={t.id} track={t} queue={allTracks} index={i} />;
                })}
              </View>
            )}
            {users.length > 0 && (
              <View>
                <Text style={styles.sectionTitle}>Comptes</Text>
                {users.map((u) => (
                  <TouchableOpacity
                    key={u.id}
                    style={styles.artistRow}
                    onPress={() => setUserView(u)}
                  >
                    {u.photoURL ? (
                      <Image source={{ uri: u.photoURL }} style={styles.artistAvatar} />
                    ) : (
                      <View style={[styles.artistAvatar, styles.avatarPlaceholder]}>
                        <Icon name="person" size={20} color={COLORS.subtext} />
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.artistName}>{u.displayName || u.email}</Text>
                      <Text style={styles.playlistSub}>{u.email}</Text>
                    </View>
                    <Icon name="chevron-forward" size={18} color={COLORS.subtext} />
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {results.artists.length > 0 && (
              <View>
                <Text style={styles.sectionTitle}>Artistes</Text>
                {results.artists.map((a) => {
                  const t = TRACKS.find((x) => x.artist === a);
                  const yt = ytResults.find((v) => v.channel === a);
                  return (
                    <TouchableOpacity
                      key={a}
                      style={styles.artistRow}
                      onPress={() => navigation.navigate("Artist", { artist: a })}
                      onLongPress={() =>
                        openCustom({
                          title: a,
                          sub: "Artiste",
                          actions: [
                            {
                              icon: "person",
                              label: `Voir l'artiste : ${a}`,
                              onPress: () =>
                                navigation.navigate("Artist", { artist: a }),
                            },
                            {
                              icon: "remove-circle",
                              label: `Supprimer l'artiste « ${a} »`,
                              danger: true,
                              onPress: async () => {
                                await flagArtist(a);
                                setRefreshTick((t) => t + 1);
                              },
                            },
                          ],
                        })
                      }
                    >
                      <Image
                        source={{ uri: (yt && yt.cover) || (t && t.cover) }}
                        style={styles.artistAvatar}
                      />
                      <Text style={styles.artistName}>{a}</Text>
                      <Icon name="chevron-forward" size={18} color={COLORS.subtext} />
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
            {results.playlists.length > 0 && (
              <View>
                <Text style={styles.sectionTitle}>Playlists</Text>
                {results.playlists.map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    style={styles.artistRow}
                    onPress={() => navigation.navigate("Playlist", { playlist: p })}
                  >
                    <Image source={{ uri: p.cover }} style={styles.playlistCover} />
                    <View>
                      <Text style={styles.artistName}>{p.name}</Text>
                      <Text style={styles.playlistSub}>
                        Playlist · {(p.tracks || []).length} titres
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <Text style={styles.sectionTitle}>Résultats YouTube</Text>
            {ytLoading && (
              <Text style={styles.ytState}>Recherche sur YouTube…</Text>
            )}
            {!ytLoading &&
              ytResults.map((v) => {
                const item = {
                  id: `yt-${v.id}`,
                  title: v.title,
                  artist: v.channel,
                  cover: v.cover,
                  duration: v.lengthSeconds || 0,
                  downloaded: false,
                  youtubeId: v.id,
                };
                return (
                <Pressable
                  key={v.id}
                  style={styles.ytRow}
                  onPress={() => {
                    playYtResult(v);
                    navigation.navigate("NowPlaying");
                  }}
                  onLongPress={() =>
                    openTrackMenu(item, () => {
                      playYtResult(v);
                      navigation.navigate("NowPlaying");
                    })
                  }
                >
                  <Image source={{ uri: v.cover }} style={styles.ytThumb} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.ytTitle} numberOfLines={2}>
                      {v.title}
                    </Text>
                    <Text style={styles.ytChannel} numberOfLines={1}>
                      {v.channel}
                    </Text>
                  </View>
                  <Icon name="logo-youtube" size={18} color={COLORS.subtext} />
                </Pressable>
                );
              })}
            {!ytLoading && !ytResults.length && (
              <Text style={styles.ytState}>
                Aucun résultat YouTube pour le moment — réessayez dans un instant.
              </Text>
            )}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={!!userView}
        transparent
        animationType="fade"
        onRequestClose={() => setUserView(null)}
      >
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={() => setUserView(null)}
        >
          <View style={styles.modalCard}>
            {userView?.photoURL ? (
              <Image source={{ uri: userView.photoURL }} style={styles.modalAvatar} />
            ) : (
              <View style={[styles.modalAvatar, styles.avatarPlaceholder]}>
                <Icon name="person" size={36} color={COLORS.subtext} />
              </View>
            )}
            <Text style={styles.modalTitle}>{userView?.displayName || "Utilisateur"}</Text>
            <Text style={styles.modalSub}>{userView?.email}</Text>
            {!!userView?.genres?.length && (
              <Text style={styles.modalSub}>
                Genres : {userView.genres.join(", ")}
              </Text>
            )}
            {!!userView?.artists?.length && (
              <Text style={styles.modalSub}>
                Artistes : {userView.artists.join(", ")}
              </Text>
            )}
            <TouchableOpacity
              style={styles.modalOk}
              onPress={() => setUserView(null)}
            >
              <Text style={styles.modalOkText}>Fermer</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: COLORS.bg },
  container: { width: "100%", flex: 1 },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingRight: 16,
    paddingTop: 60,
    paddingBottom: 16,
  },
  title: { color: COLORS.text, fontSize: 28, fontWeight: "800", paddingLeft: 16 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1f1f1f",
    borderRadius: 500,
    marginHorizontal: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  input: { flex: 1, color: COLORS.text, fontSize: 16 },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: "800",
    paddingHorizontal: 16,
    marginTop: 24,
    marginBottom: 8,
  },
  recents: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 16,
  },
  recentChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: COLORS.card,
    borderRadius: 500,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  recentText: { color: COLORS.text, fontSize: 13, fontWeight: "600" },
  categories: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 16,
    gap: 10,
  },
  category: {
    width: "47%",
    height: 100,
    borderRadius: 8,
    padding: 12,
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  categoryName: { color: "#fff", fontWeight: "700", fontSize: 16 },
  categoryCover: {
    position: "absolute",
    right: -12,
    bottom: -12,
    width: 64,
    height: 64,
    borderRadius: 4,
    transform: [{ rotate: "25deg" }],
    shadowColor: "#000",
    shadowOpacity: 0.4,
    shadowRadius: 6,
  },
  noResult: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: "700",
    paddingHorizontal: 16,
    marginTop: 24,
  },
  noResultSub: {
    color: COLORS.subtext,
    fontSize: 14,
    paddingHorizontal: 16,
    marginTop: 8,
  },
  artistRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  artistAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.card,
  },
  avatarPlaceholder: { alignItems: "center", justifyContent: "center" },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    alignItems: "center",
    justifyContent: "center",
  },
  modalCard: {
    width: "86%",
    maxWidth: 340,
    backgroundColor: "#282828",
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
  },
  modalAvatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: COLORS.card,
    marginBottom: 12,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: "800" },
  modalSub: { color: COLORS.subtext, fontSize: 14, marginTop: 6, textAlign: "center" },
  modalOk: {
    backgroundColor: COLORS.green,
    borderRadius: 500,
    paddingVertical: 10,
    paddingHorizontal: 22,
    marginTop: 16,
  },
  modalOkText: { color: "#000", fontWeight: "800", fontSize: 14 },
  artistName: { color: COLORS.text, fontSize: 16, fontWeight: "600" },
  playlistCover: {
    width: 48,
    height: 48,
    borderRadius: 4,
    backgroundColor: COLORS.card,
  },
  playlistSub: { color: COLORS.subtext, fontSize: 13, marginTop: 2 },
  ytState: { color: COLORS.subtext, fontSize: 14, paddingHorizontal: 16 },
  ytRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  ytThumb: {
    width: 100,
    height: 56,
    borderRadius: 6,
    backgroundColor: COLORS.card,
  },
  ytTitle: { color: COLORS.text, fontSize: 15, fontWeight: "600" },
  ytChannel: { color: COLORS.subtext, fontSize: 13, marginTop: 2 },
  iframeWrap: { paddingHorizontal: 16, marginTop: 4 },
});
