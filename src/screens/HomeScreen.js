import React from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { TRACKS, PLAYLISTS } from "../data/tracks";
import TrackRow from "../components/TrackRow";
import Pressable from "../components/Pressable";
import { usePlayer } from "../context/PlayerContext";

export default function HomeScreen({ navigation }) {
  const { playTracks } = usePlayer();
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Bonjour" : hour < 18 ? "Bon après-midi" : "Bonsoir";

  return (
    <View style={styles.outer}>
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 24 }}>
      <View style={styles.header}>
        <Text style={styles.greeting}>{greeting}</Text>
        <View style={styles.headerIcons}>
          <Ionicons name="notifications-outline" size={24} color="#fff" />
          <Ionicons name="time-outline" size={24} color="#fff" />
          <Ionicons name="settings-outline" size={24} color="#fff" />
        </View>
      </View>

      <View style={styles.grid}>
        {PLAYLISTS.slice(0, 4).map((p) => (
          <Pressable key={p.id} style={styles.tile}>
            <Image source={{ uri: p.cover }} style={styles.tileCover} />
            <Text style={styles.tileName} numberOfLines={2}>
              {p.name}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.sectionTitle}>Écoutés récemment</Text>
      {TRACKS.map((t, i) => (
        <TrackRow key={t.id} track={t} queue={TRACKS} index={i} />
      ))}

      <TouchableOpacity
        style={styles.playAll}
        onPress={() => {
          playTracks(TRACKS, 0);
          navigation.navigate("NowPlaying");
        }}
      >
        <Ionicons name="play-circle" size={28} color="#1ed760" />
        <Text style={styles.playAllText}>Tout lire</Text>
      </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: "#121212", alignItems: "center" },
  container: { width: "100%", maxWidth: 860, backgroundColor: "#121212" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 56,
    paddingBottom: 12,
  },
  greeting: { color: "#fff", fontSize: 26, fontWeight: "700" },
  headerIcons: { flexDirection: "row", gap: 18 },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 8,
    gap: 8,
  },
  tile: {
    width: "47%",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 6,
    overflow: "hidden",
    marginBottom: 8,
  },
  tileCover: { width: 56, height: 56, backgroundColor: "#333" },
  tileName: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 13,
    marginLeft: 8,
    flex: 1,
  },
  sectionTitle: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "700",
    paddingHorizontal: 16,
    marginTop: 16,
    marginBottom: 8,
  },
  playAll: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: "#1ed76022",
    borderRadius: 24,
    paddingVertical: 12,
  },
  playAllText: { color: "#1ed760", fontWeight: "700", fontSize: 15 },
});
