import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  Image,
  Platform,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { TRACKS, PLAYLISTS } from "../data/tracks";
import TrackRow from "../components/TrackRow";
import MenuButton from "../components/MenuButton";
import Pressable from "../components/Pressable";
import { usePlayer } from "../context/PlayerContext";
import { COLORS } from "../theme";

const YT_KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";

function collectVideos(node, out, seen) {
  if (!node || typeof node !== "object") return;
  if (node.videoId && node.title && node.title.runs && !seen.has(node.videoId)) {
    seen.add(node.videoId);
    out.push({
      id: node.videoId,
      title: node.title.runs.map((r) => r.text).join(""),
      channel:
        (node.longBylineText && node.longBylineText.runs?.[0]?.text) ||
        (node.ownerText && node.ownerText.runs?.[0]?.text) ||
        "YouTube",
      cover: `https://i.ytimg.com/vi/${node.videoId}/hqdefault.jpg`,
    });
  }
  Object.values(node).forEach((v) => collectVideos(v, out, seen));
}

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
  const { playYouTubeItem } = usePlayer();
  const q = query.trim().toLowerCase();

  useEffect(() => {
    if (!q) {
      setYtResults([]);
      setYtIframe(false);
      return;
    }
    setYtLoading(true);
    const t = setTimeout(async () => {
      try {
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
              query: query.trim(),
            }),
          }
        );
        const data = await res.json();
        const out = [];
        collectVideos(data, out, new Set());
        setYtResults(out.slice(0, 12));
        setYtIframe(false);
      } catch (e) {
        setYtResults([]);
        setYtIframe(true);
      } finally {
        setYtLoading(false);
      }
    }, 450);
    return () => clearTimeout(t);
  }, [q]);

  const results = useMemo(() => {
    if (!q) return { tracks: [], playlists: [], artists: [] };
    return {
      tracks: TRACKS.filter(
        (t) =>
          t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q)
      ),
      playlists: PLAYLISTS.filter((p) => p.name.toLowerCase().includes(q)),
      artists: [...new Set(TRACKS.map((t) => t.artist))].filter((a) =>
        a.toLowerCase().includes(q)
      ),
    };
  }, [q]);

  const submit = () => {
    if (q && !recents.includes(query.trim())) {
      setRecents([query.trim(), ...recents].slice(0, 6));
    }
  };

  const hasResults =
    results.tracks.length + results.playlists.length + results.artists.length > 0;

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
          <Ionicons name="search" size={20} color={COLORS.subtext} />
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
              <Ionicons name="close-circle" size={20} color={COLORS.subtext} />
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
                      <Ionicons name="time-outline" size={14} color={COLORS.subtext} />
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
                  const i = TRACKS.findIndex((x) => x.id === t.id);
                  return <TrackRow key={t.id} track={t} queue={TRACKS} index={i} />;
                })}
              </View>
            )}
            {results.artists.length > 0 && (
              <View>
                <Text style={styles.sectionTitle}>Artistes</Text>
                {results.artists.map((a) => {
                  const t = TRACKS.find((x) => x.artist === a);
                  return (
                    <View key={a} style={styles.artistRow}>
                      <Image source={{ uri: t.cover }} style={styles.artistAvatar} />
                      <Text style={styles.artistName}>{a}</Text>
                    </View>
                  );
                })}
              </View>
            )}
            {results.playlists.length > 0 && (
              <View>
                <Text style={styles.sectionTitle}>Playlists</Text>
                {results.playlists.map((p) => (
                  <View key={p.id} style={styles.artistRow}>
                    <Image source={{ uri: p.cover }} style={styles.playlistCover} />
                    <View>
                      <Text style={styles.artistName}>{p.name}</Text>
                      <Text style={styles.playlistSub}>Playlist · {p.count} titres</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            <Text style={styles.sectionTitle}>Résultats YouTube</Text>
            {ytLoading && (
              <Text style={styles.ytState}>Recherche sur YouTube…</Text>
            )}
            {!ytLoading &&
              ytResults.map((v) => (
                <Pressable
                  key={v.id}
                  style={styles.ytRow}
                  onPress={() => {
                    playYouTubeItem({
                      id: `yt-${v.id}`,
                      title: v.title,
                      artist: v.channel,
                      cover: v.cover,
                      duration: 0,
                      downloaded: false,
                      youtubeId: v.id,
                    });
                    navigation.navigate("NowPlaying");
                  }}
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
                  <Ionicons name="logo-youtube" size={18} color={COLORS.subtext} />
                </Pressable>
              ))}
            {!ytLoading && ytIframe && Platform.OS === "web" && (
              <View style={styles.iframeWrap}>
                {require("react-native-web").unstable_createElement("iframe", {
                  src: `https://www.youtube.com/results?search_query=${encodeURIComponent(
                    query.trim()
                  )}`,
                  style: { width: "100%", height: 560, border: 0, borderRadius: 8 },
                  allow: "autoplay; encrypted-media; fullscreen",
                  title: "resultats-youtube",
                })}
              </View>
            )}
          </View>
        )}
      </ScrollView>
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
