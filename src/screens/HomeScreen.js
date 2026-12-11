import React, { useEffect, useRef, useState } from "react";

const NATIVE = Platform.OS !== "web";
import {
  View,
  Text,
  ScrollView,
  Image,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Platform,
  useWindowDimensions,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Icon from "../components/Icon";
import { TRACKS, SHELVES } from "../data/tracks";
import Pressable from "../components/Pressable";
import Card from "../components/Card";
import MenuButton from "../components/MenuButton";
import { usePlayer } from "../context/PlayerContext";
import { useTrackMenu } from "../context/TrackMenuContext";

import { searchYouTube, getUserProfile, getAllPlaylists, getSharedTracks, getRecentlyPlayed } from "../services/search";
import { COLORS } from "../theme";

export default function HomeScreen({ navigation }) {
  const { playTrackAt, playYouTubeItem } = usePlayer();
  const { open: openTrackMenu } = useTrackMenu();
  const [reco, setReco] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [profile, setProfile] = useState(null);
  const [imported, setImported] = useState([]);
  const [recent, setRecent] = useState([]);

  useEffect(() => {
    getAllPlaylists().then(setPlaylists).catch(() => setPlaylists([]));
    getUserProfile().then(setProfile).catch(() => {});
    getSharedTracks().then(setImported).catch(() => setImported([]));
    getRecentlyPlayed(12).then(setRecent).catch(() => setRecent([]));
    const unsub = navigation.addListener("focus", () => {
      getAllPlaylists().then(setPlaylists).catch(() => {});
      getUserProfile().then(setProfile).catch(() => {});
      getSharedTracks().then(setImported).catch(() => setImported([]));
      getRecentlyPlayed(12).then(setRecent).catch(() => setRecent([]));
    });
    return unsub;
  }, [navigation]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const p = await getUserProfile();
        if (!p || !alive) return;
        const queries = [];
        (p.artists || []).slice(0, 2).forEach((a) => queries.push(`${a} official audio`));
        (p.genres || []).slice(0, 2).forEach((g) => queries.push(`${g} top hits 2024`));
        for (const q of queries) {
          try {
            const res = await searchYouTube(q);
            if (alive && res.length) {
              setReco(res.slice(0, 10));
              return;
            }
          } catch (e) { /* non bloquant : on ignore */ }
        }
      } catch (e) { /* non bloquant : on ignore */ }
    })();
    return () => {
      alive = false;
    };
  }, []);
  const { width: screenW } = useWindowDimensions();
  const wide = screenW >= 900; // version ordinateur (>= 900 px) : ne touche pas au mobile
  const cardSize = wide ? 180 : screenW < 600 ? 118 : 160;
  const tileCols = wide ? 3 : 2;
  const tileW = wide
    ? Math.min(340, (screenW - 380) / tileCols)
    : (screenW - 40) / 2;
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 650,
      useNativeDriver: NATIVE,
    }).start();
  }, []);

  const animStyle = {
    opacity: anim,
    transform: [
      { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [36, 0] }) },
    ],
  };

  const hour = new Date().getHours();
  const base =
    hour < 12 ? "Bonjour" : hour < 18 ? "Bon après-midi" : "Bonsoir";
  const greeting = profile?.displayName
    ? `${base}, ${profile.displayName}`
    : base;

  const shelfItems = (shelf) => {
    // « Écoutés récemment » = vrais morceaux écoutés (historique), repli sur le catalogue
    if (shelf.id === "s1") return recent.length ? recent : TRACKS;
    return shelf.type === "tracks" ? TRACKS : playlists;
  };

  return (
    <View style={styles.outer}>
      <LinearGradient
        colors={["#2e2e2e", COLORS.bg]}
        style={[styles.topGradient, wide && { height: 320 }]}
      />
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          style={[styles.header, wide && styles.headerWide, animStyle]}
        >
          <View style={styles.greetRow}>
            <Text style={[styles.greeting, wide && styles.greetingWide]}>
              {greeting}
            </Text>
          </View>
          {!wide && <MenuButton />}
        </Animated.View>

        <Animated.View
          style={[styles.grid, wide && styles.gridWide, animStyle]}
        >
          {playlists.slice(0, 5).map((p) => (
            <Pressable
              key={p.id}
              style={[styles.tile, { width: tileW }]}
              onPress={() => navigation.navigate("Playlist", { playlist: p })}
            >
              <View style={styles.tileRow}>
                <Image
                  source={{ uri: p.cover }}
                  style={[styles.tileCover, wide && styles.tileCoverWide]}
                />
                <Text
                  style={[styles.tileName, wide && styles.tileNameWide]}
                  numberOfLines={2}
                >
                  {p.name}
                </Text>
              </View>
            </Pressable>
          ))}
          {playlists.length > 0 && (
            <Pressable
              style={[styles.tile, { width: tileW }]}
              onPress={() => navigation.navigate("Bibliothèque")}
            >
              <View style={styles.tileRow}>
                <View
                  style={[
                    styles.tileCover,
                    styles.tileAdd,
                    wide && styles.tileCoverWide,
                  ]}
                >
                  <Icon name="add" size={30} color={COLORS.text} />
                </View>
                <Text
                  style={[styles.tileName, wide && styles.tileNameWide]}
                  numberOfLines={2}
                >
                  Nouvelle playlist
                </Text>
              </View>
            </Pressable>
          )}
        </Animated.View>

        {reco.length > 0 && (
          <Animated.View style={animStyle}>
            <View style={[styles.sectionHead, wide && styles.sectionHeadWide]}>
              <Text style={[styles.sectionTitle, wide && styles.sectionTitleWide]}>
                Recommandé pour toi
              </Text>
              {wide && (
                <TouchableOpacity
                  onPress={() => navigation.navigate("Bibliothèque")}
                >
                  <Text style={styles.showAll}>Afficher tout</Text>
                </TouchableOpacity>
              )}
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: wide ? 24 : 16 }}
            >
              {reco.map((v, i) => (
                <Card
                  size={cardSize}
                  key={v.id}
                  cover={v.cover}
                  title={v.title}
                  subtitle={v.channel}
                  onPress={() => {
                    const list = reco.map((r) => ({
                      id: `yt-${r.id}`,
                      title: r.title,
                      artist: r.channel,
                      cover: r.cover,
                      duration: r.lengthSeconds || 0,
                      downloaded: false,
                      youtubeId: r.id,
                    }));
                    playTrackAt(i, list, true);
                    navigation.navigate("NowPlaying");
                  }}
                />
              ))}
            </ScrollView>
          </Animated.View>
        )}

        {SHELVES.map((shelf) => (
          <Animated.View key={shelf.id} style={animStyle}>
            <View style={[styles.sectionHead, wide && styles.sectionHeadWide]}>
              <Text style={[styles.sectionTitle, wide && styles.sectionTitleWide]}>
                {shelf.title}
              </Text>
              {wide && (
                <TouchableOpacity
                  onPress={() => navigation.navigate("Bibliothèque")}
                >
                  <Text style={styles.showAll}>Afficher tout</Text>
                </TouchableOpacity>
              )}
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: wide ? 24 : 16 }}
            >
              {shelfItems(shelf).map((item, i) => (
                <Card
                  size={cardSize}
                  key={item.id}
                  cover={item.cover}
                  title={item.title || item.name}
                  subtitle={
                    shelf.type === "tracks"
                      ? item.artist
                      : `Playlist · ${(item.tracks || []).length || item.count || 0} titres`
                  }
                  onPress={() => {
                    if (shelf.type === "tracks") {
                      playTrackAt(i, shelfItems(shelf), true);
                      navigation.navigate("NowPlaying");
                    } else {
                      navigation.navigate("Playlist", { playlist: item });
                    }
                  }}
                />
              ))}
            </ScrollView>
          </Animated.View>
        ))}

        {imported.length > 0 && (
          <Animated.View style={animStyle}>
            <View style={[styles.sectionHead, wide && styles.sectionHeadWide]}>
              <Text style={[styles.sectionTitle, wide && styles.sectionTitleWide]}>
                Musiques importées
              </Text>
              {wide && (
                <TouchableOpacity
                  onPress={() => navigation.navigate("Bibliothèque")}
                >
                  <Text style={styles.showAll}>Afficher tout</Text>
                </TouchableOpacity>
              )}
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: wide ? 24 : 16 }}
            >
              {imported.map((t, i) => (
                <Card
                  size={cardSize}
                  key={t.id}
                  cover={t.cover}
                  title={t.title}
                  subtitle={t.artist}
                  onPress={() => {
                    playTrackAt(i, imported, true);
                    navigation.navigate("NowPlaying");
                  }}
                  onLongPress={() =>
                    openTrackMenu(t, () => {
                      playTrackAt(i, imported, true);
                      navigation.navigate("NowPlaying");
                    })
                  }
                />
              ))}
            </ScrollView>
          </Animated.View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: COLORS.bg },
  topGradient: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 240,
  },
  container: { width: "100%", flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 60,
    paddingBottom: 16,
  },
  headerWide: { paddingHorizontal: 24, paddingTop: 72, paddingBottom: 20 },
  greetRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  greeting: { color: COLORS.text, fontSize: 22, fontWeight: "800" },
  greetingWide: { fontSize: 32 },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 8,
  },
  gridWide: { paddingHorizontal: 24, gap: 8 },
  tile: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 6,
    overflow: "hidden",
    minWidth: 140,
  },
  tileRow: { flexDirection: "row", alignItems: "center", flex: 1, minWidth: 0 },
  tileCover: { width: 64, height: 64, backgroundColor: "#333" },
  tileCoverWide: { width: 80, height: 80 },
  tileAdd: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  tileName: {
    color: COLORS.text,
    fontWeight: "700",
    fontSize: 13,
    marginLeft: 10,
    flex: 1,
    minWidth: 0,
  },
  tileNameWide: { fontSize: 16, marginLeft: 12 },
  sectionHead: { paddingHorizontal: 16, marginTop: 24, marginBottom: 12 },
  sectionHeadWide: {
    paddingHorizontal: 24,
    marginTop: 28,
    marginBottom: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: "800",
  },
  sectionTitleWide: { fontSize: 24 },
  showAll: {
    color: COLORS.subtext,
    fontSize: 13,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
});
