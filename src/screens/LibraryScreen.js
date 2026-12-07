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
import Logo from "../components/Logo";
import MenuButton from "../components/MenuButton";
import { COLORS } from "../theme";

export default function LibraryScreen({ navigation }) {
  const downloaded = TRACKS.filter((t) => t.downloaded);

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
        <Ionicons name="search" size={18} color={COLORS.subtext} />
        <Text style={styles.sortText}>Récents</Text>
      </View>

      <Text style={styles.sectionTitle}>Playlists</Text>
      {PLAYLISTS.map((p) => (
        <TouchableOpacity key={p.id} style={styles.playlistRow}>
          <Image source={{ uri: p.cover }} style={styles.playlistCover} />
          <View style={{ flex: 1 }}>
            <Text style={styles.playlistName}>{p.name}</Text>
            <Text style={styles.playlistSub}>Playlist · {p.count} titres</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#b3b3b3" />
        </TouchableOpacity>
      ))}

      <Text style={styles.sectionTitle}>
        Téléchargés ({downloaded.length})
      </Text>
      {downloaded.map((t) => {
        const i = TRACKS.findIndex((x) => x.id === t.id);
        return <TrackRow key={t.id} track={t} queue={TRACKS} index={i} />;
      })}

      <Text style={styles.sectionTitle}>Tous les titres</Text>
      {TRACKS.map((t, i) => (
        <TrackRow key={t.id} track={t} queue={TRACKS} index={i} />
      ))}
      </ScrollView>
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
  },
  playlistCover: {
    width: 56,
    height: 56,
    borderRadius: 6,
    backgroundColor: "#282828",
  },
  playlistName: { color: "#fff", fontSize: 16, fontWeight: "600", marginLeft: 12 },
  playlistSub: { color: "#b3b3b3", fontSize: 13, marginLeft: 12, marginTop: 2 },
});
