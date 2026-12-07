import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  Image,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { TRACKS } from "../data/tracks";
import TrackRow from "../components/TrackRow";
import MenuButton from "../components/MenuButton";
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
  const results = TRACKS.filter(
    (t) =>
      t.title.toLowerCase().includes(query.toLowerCase()) ||
      t.artist.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <View style={styles.outer}>
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 24 }}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>Rechercher</Text>
        <MenuButton />
      </View>
      <View style={styles.searchBox}>
        <Ionicons name="search" size={20} color="#b3b3b3" />
        <TextInput
          style={styles.input}
          placeholder="Titre, artiste, album..."
          placeholderTextColor="#b3b3b3"
          value={query}
          onChangeText={setQuery}
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={() => setQuery("")}>
            <Ionicons name="close-circle" size={20} color="#b3b3b3" />
          </TouchableOpacity>
        )}
      </View>

      {query.length === 0 ? (
        <View>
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
          <Text style={styles.sectionTitle}>
            {results.length} résultat{results.length > 1 ? "s" : ""}
          </Text>
          {results.map((t) => {
            const i = TRACKS.findIndex((x) => x.id === t.id);
            return <TrackRow key={t.id} track={t} queue={TRACKS} index={i} />;
          })}
          {results.length === 0 && (
            <Text style={styles.noResult}>Aucun résultat pour « {query} »</Text>
          )}
        </View>
      )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: "#121212", alignItems: "center" },
  container: { width: "100%", maxWidth: 860, backgroundColor: "#121212" },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingRight: 16,
    paddingTop: 60,
    paddingBottom: 16,
  },
  title: {
    color: COLORS.text,
    fontSize: 28,
    fontWeight: "800",
    paddingLeft: 16,
  },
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
  input: { flex: 1, color: "#fff", fontSize: 16 },
  sectionTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "700",
    paddingHorizontal: 16,
    marginTop: 24,
    marginBottom: 12,
  },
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
  noResult: { color: "#b3b3b3", paddingHorizontal: 16 },
});
