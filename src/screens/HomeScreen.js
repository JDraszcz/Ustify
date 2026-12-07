import React from "react";
import {
  View,
  Text,
  ScrollView,
  Image,
  StyleSheet,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { TRACKS, PLAYLISTS, SHELVES } from "../data/tracks";
import TrackRow from "../components/TrackRow";
import Pressable from "../components/Pressable";
import Card from "../components/Card";
import MenuButton from "../components/MenuButton";
import { usePlayer } from "../context/PlayerContext";
import { COLORS } from "../theme";

export default function HomeScreen({ navigation }) {
  const { playTracks, playTrackAt } = usePlayer();
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Bonjour" : hour < 18 ? "Bon après-midi" : "Bonsoir";

  const shelfItems = (type) =>
    type === "tracks" ? TRACKS : PLAYLISTS;

  return (
    <View style={styles.outer}>
      <LinearGradient colors={["#2e2e2e", COLORS.bg]} style={styles.topGradient} />
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.greeting}>{greeting}</Text>
          <MenuButton />
        </View>

        <View style={styles.grid}>
          {PLAYLISTS.slice(0, 6).map((p) => (
            <Pressable key={p.id} style={styles.tile}>
              <Image source={{ uri: p.cover }} style={styles.tileCover} />
              <Text style={styles.tileName} numberOfLines={2}>
                {p.name}
              </Text>
            </Pressable>
          ))}
        </View>

        {SHELVES.map((shelf) => (
          <View key={shelf.id}>
            <Text style={styles.sectionTitle}>{shelf.title}</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 16 }}
            >
              {shelfItems(shelf.type).map((item, i) => (
                <Card
                  key={item.id}
                  cover={item.cover}
                  title={item.title || item.name}
                  subtitle={
                    shelf.type === "tracks"
                      ? item.artist
                      : `Playlist · ${item.count} titres`
                  }
                  onPress={() => {
                    if (shelf.type === "tracks") {
                      playTrackAt(i, TRACKS);
                      navigation.navigate("NowPlaying");
                    }
                  }}
                />
              ))}
            </ScrollView>
          </View>
        ))}

        <Text style={styles.sectionTitle}>Tous les titres</Text>
        {TRACKS.map((t, i) => (
          <TrackRow key={t.id} track={t} queue={TRACKS} index={i} />
        ))}

        <Pressable
          style={styles.playAll}
          onPress={() => {
            playTracks(TRACKS, 0);
            navigation.navigate("NowPlaying");
          }}
        >
          <Ionicons name="play-circle" size={30} color={COLORS.green} />
          <Text style={styles.playAllText}>Tout lire</Text>
        </Pressable>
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
  greeting: { color: COLORS.text, fontSize: 28, fontWeight: "800" },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 8,
  },
  tile: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 6,
    overflow: "hidden",
    minWidth: 140,
  },
  tileCover: { width: 64, height: 64, backgroundColor: "#333" },
  tileName: {
    color: COLORS.text,
    fontWeight: "700",
    fontSize: 13,
    marginLeft: 10,
    flex: 1,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: "800",
    paddingHorizontal: 16,
    marginTop: 24,
    marginBottom: 12,
  },
  playAll: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginHorizontal: 16,
    marginTop: 24,
    backgroundColor: "rgba(30,215,96,0.12)",
    borderRadius: 500,
    paddingVertical: 12,
  },
  playAllText: { color: COLORS.green, fontWeight: "700", fontSize: 15 },
});
