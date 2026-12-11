import React, { useEffect, useState } from "react";

import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
} from "react-native";

import Icon from "../components/Icon";

import Pressable from "../components/Pressable";

import MenuButton from "../components/MenuButton";

import { usePlayer } from "../context/PlayerContext";

import { searchYouTube, getUserProfile } from "../services/search";

import { COLORS } from "../theme";

const DEFAULT_GENRES = ["Pop", "Hip-Hop", "Rap", "Rock", "Électro", "Français"];

export default function RadioScreen({ navigation }) {
  const { playTracks } = usePlayer();
  const [genres, setGenres] = useState(DEFAULT_GENRES);
  const [artists, setArtists] = useState([]);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    getUserProfile().then((p) => {
      if (!p) return;
      if (p.genres?.length) setGenres(p.genres);
      if (p.artists?.length) setArtists(p.artists);
    });
  }, []);

  const startRadio = async (label, query) => {
    if (busy) return;
    setBusy(label);
    try {
      const res = await searchYouTube(query);
      const items = res.slice(0, 12).map((v) => ({
        id: `yt-${v.id}`,
        title: v.title,
        artist: v.channel,
        cover: v.cover,
        duration: 0,
        downloaded: false,
        youtubeId: v.id,
      }));
      if (items.length) {
        playTracks(items, 0);
        navigation.navigate("NowPlaying");
      }
    } catch (e) { /* non bloquant : on ignore */ }
    setBusy("");
  };

  return (
    <View style={styles.outer}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Radio</Text>
          <MenuButton />
        </View>
        <Text style={styles.sub}>
          Lance une radio sur tes genres préférés — l'automix enchaîne
          ensuite les titres du même style.
        </Text>

        {artists.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>D'après tes artistes</Text>
            <View style={styles.chips}>
              {artists.slice(0, 6).map((a) => (
                <Pressable
                  key={a}
                  style={styles.chip}
                  onPress={() => startRadio(a, `${a} official audio`)}
                >
                  <Icon name="radio" size={16} color={COLORS.green} />
                  <Text style={styles.chipText}>
                    {busy === a ? "Chargement…" : a}
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        )}

        <Text style={styles.sectionTitle}>Par genre</Text>
        <View style={styles.chips}>
          {genres.map((g) => (
            <Pressable
              key={g}
              style={styles.chip}
              onPress={() => startRadio(g, `${g} top hits 2024`)}
            >
              <Icon name="radio" size={16} color={COLORS.green} />
              <Text style={styles.chipText}>
                {busy === g ? "Chargement…" : `Radio ${g}`}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: COLORS.bg },
  container: { width: "100%", maxWidth: 640, alignSelf: "center", flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 60,
    paddingBottom: 8,
  },
  title: { color: COLORS.text, fontSize: 28, fontWeight: "800" },
  sub: { color: COLORS.subtext, fontSize: 14, paddingHorizontal: 16, lineHeight: 20 },
  sectionTitle: {
    color: COLORS.subtext,
    fontSize: 13,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1,
    paddingHorizontal: 16,
    marginTop: 24,
    marginBottom: 10,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    paddingHorizontal: 16,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.card,
    borderRadius: 500,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "rgba(30,215,96,0.35)",
  },
  chipText: { color: COLORS.text, fontWeight: "700", fontSize: 14 },
});
