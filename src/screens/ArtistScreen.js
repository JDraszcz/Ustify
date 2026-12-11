import React, { useEffect, useState } from "react";

import {
  View,
  Text,
  ScrollView,
  Image,
  StyleSheet,
  TouchableOpacity,
} from "react-native";

import { LinearGradient } from "expo-linear-gradient";

import Icon from "../components/Icon";

import Pressable from "../components/Pressable";

import { usePlayer } from "../context/PlayerContext";

import { useTrackMenu } from "../context/TrackMenuContext";

import { searchArtistTracks, getLatestAlbumCover } from "../services/search";

import { COLORS } from "../theme";

const PAGE = 5;

export default function ArtistScreen({ route, navigation }) {
  const artist = route.params?.artist || "";
  const channelId = route.params?.channelId || null;
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const [albumCover, setAlbumCover] = useState(null);
  const { playYouTubeItem } = usePlayer();
  const { open: openTrackMenu } = useTrackMenu();

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setAlbumCover(null);
    // UNIQUEMENT le contenu de la chaîne officielle de l'artiste
    // (pas les autres comptes qui portent le même nom)
    searchArtistTracks(artist, channelId)
      .then((r) => {
        if (alive) setResults(r);
      })
      .catch(() => {})
      .finally(() => alive && setLoading(false));
    getLatestAlbumCover(artist)
      .then((c) => {
        if (alive) setAlbumCover(c);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [artist, channelId]);

  const visible = showAll ? results : results.slice(0, PAGE);

  return (
    <View style={styles.outer}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        <View style={styles.hero}>
          {albumCover ? (
            <Image source={{ uri: albumCover }} style={styles.heroBg} />
          ) : (
            <View style={[styles.heroBg, { backgroundColor: "#3a3a3a" }]} />
          )}
          <LinearGradient
            colors={["rgba(18,18,18,0.05)", "rgba(18,18,18,0.55)", COLORS.bg]}
            locations={[0, 0.55, 1]}
            style={styles.heroFade}
          />
          <TouchableOpacity
            style={styles.back}
            onPress={() => navigation.goBack()}
          >
            <Icon name="chevron-back" size={26} color="#fff" />
          </TouchableOpacity>
          <View style={styles.heroContent}>
            <Text style={styles.kind}>Artiste</Text>
            <Text style={styles.name} numberOfLines={2}>
              {artist}
            </Text>
            <Text style={styles.sub}>
              {loading ? "Chargement…" : `${results.length} titres trouvés`}
            </Text>
          </View>
        </View>

        {visible.map((v) => {
          const item = {
            id: `yt-${v.id}`,
            title: v.title,
            artist: v.channel,
            cover: v.cover,
            duration: 0,
            downloaded: false,
            youtubeId: v.id,
          };
          return (
            <Pressable
              key={v.id}
              style={styles.row}
              onPress={() => {
                playYouTubeItem(item);
                navigation.navigate("NowPlaying");
              }}
              onLongPress={() =>
                openTrackMenu(item, () => {
                  playYouTubeItem(item);
                  navigation.navigate("NowPlaying");
                })
              }
            >
              <Image source={{ uri: v.cover }} style={styles.thumb} />
              <View style={{ flex: 1 }}>
                <Text style={styles.title} numberOfLines={2}>
                  {v.title}
                </Text>
                <Text style={styles.channel} numberOfLines={1}>
                  {v.channel}
                </Text>
              </View>
              <Icon name="logo-youtube" size={18} color={COLORS.subtext} />
            </Pressable>
          );
        })}

        {!loading && results.length > PAGE && (
          <TouchableOpacity
            style={styles.moreBtn}
            onPress={() => setShowAll((s) => !s)}
          >
            <Text style={styles.moreText}>
              {showAll
                ? "Afficher moins"
                : `Voir tous les titres de ${artist} (${results.length})`}
            </Text>
            <Icon
              name={showAll ? "chevron-up" : "chevron-down"}
              size={18}
              color={COLORS.green}
            />
          </TouchableOpacity>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: COLORS.bg },
  container: { width: "100%", flex: 1 },
  hero: { height: 340, justifyContent: "flex-end" },
  heroBg: { ...StyleSheet.absoluteFillObject, width: "100%", height: "100%" },
  heroFade: { ...StyleSheet.absoluteFillObject },
  heroContent: { paddingHorizontal: 16, paddingBottom: 20 },
  back: { position: "absolute", top: 48, left: 12, zIndex: 2, padding: 6 },
  kind: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginTop: 24,
  },
  name: {
    color: COLORS.text,
    fontSize: 40,
    fontWeight: "900",
    marginTop: 4,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowRadius: 12,
  },
  sub: { color: "#e8e8e8", fontSize: 14, marginTop: 6, fontWeight: "600" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  thumb: {
    width: 100,
    height: 56,
    borderRadius: 6,
    backgroundColor: COLORS.card,
  },
  title: { color: COLORS.text, fontSize: 15, fontWeight: "600" },
  channel: { color: COLORS.subtext, fontSize: 13, marginTop: 2 },
  moreBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginHorizontal: 16,
    marginTop: 20,
    backgroundColor: "rgba(30,215,96,0.12)",
    borderRadius: 500,
    paddingVertical: 12,
  },
  moreText: { color: COLORS.green, fontWeight: "700", fontSize: 15 },
});
