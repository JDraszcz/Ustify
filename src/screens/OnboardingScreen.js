import React, { useEffect, useRef, useState } from "react";

import {
  View,
  Text,
  TextInput,
  ScrollView,
  StyleSheet,
  Animated,
  Platform,
} from "react-native";

const NATIVE = Platform.OS !== "web";

import Logo from "../components/Logo";

import Pressable from "../components/Pressable";

import { saveUserProfile } from "../services/search";

import { COLORS } from "../theme";

const GENRES = [
  "Pop",
  "Hip-Hop",
  "Rap",
  "Rock",
  "Électro",
  "Jazz",
  "R&B",
  "Classique",
  "Latino",
  "Reggae",
  "Métal",
  "Indie",
  "Français",
  "K-Pop",
];

export default function OnboardingScreen({ onDone }) {
  const [genres, setGenres] = useState([]);
  const [artists, setArtists] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const fade = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 450, useNativeDriver: NATIVE }),
      Animated.timing(slide, { toValue: 0, duration: 450, useNativeDriver: NATIVE }),
    ]).start();
  }, []);

  const toggle = (g) =>
    setGenres((cur) =>
      cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g]
    );

  const finish = async (skip) => {
    setBusy(true);
    setError("");
    try {
      await saveUserProfile({
        name: name.trim(),
        genres: skip ? [] : genres,
        artists: skip
          ? []
          : artists
              .split(",")
              .map((a) => a.trim())
              .filter(Boolean),
      });
      onDone?.();
    } catch (e) {
      setError(e.message || "Erreur lors de l'enregistrement");
      setBusy(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Animated.View
        style={{
          opacity: fade,
          transform: [{ translateY: slide }],
        }}
      >
      <View style={styles.logoRow}>
        <Logo size={44} />
        <Text style={styles.title}>Bienvenue sur Ustify</Text>
      </View>
      <Text style={styles.sub}>
        Quelques questions pour personnaliser tes recommandations.
      </Text>

      <TextInput
        style={styles.input}
        placeholder="Ton prénom (facultatif)"
        placeholderTextColor={COLORS.subtext}
        value={name}
        onChangeText={setName}
      />

      <Text style={styles.sectionTitle}>Tes genres préférés</Text>
      <View style={styles.chips}>
        {GENRES.map((g) => {
          const on = genres.includes(g);
          return (
            <Pressable
              key={g}
              style={[styles.chip, on && styles.chipOn]}
              onPress={() => toggle(g)}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{g}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.sectionTitle}>Tes artistes préférés</Text>
      <TextInput
        style={styles.input}
        placeholder="Ex. Daft Punk, Aya Nakamura, Kendrick Lamar…"
        placeholderTextColor={COLORS.subtext}
        value={artists}
        onChangeText={setArtists}
        multiline
      />
      <Text style={styles.hint}>Séparés par des virgules.</Text>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable
        style={styles.btnPrimary}
        onPress={() => finish(false)}
      >
        <Text style={styles.btnPrimaryText}>
          {busy ? "…" : "Terminer"}
        </Text>
      </Pressable>
      <Pressable style={styles.btnGhost} onPress={() => finish(true)}>
        <Text style={styles.btnGhostText}>Passer cette étape</Text>
      </Pressable>
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 24, paddingTop: 70, paddingBottom: 40 },
  logoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
  },
  title: { color: COLORS.text, fontSize: 26, fontWeight: "800" },
  sub: { color: COLORS.subtext, fontSize: 15, marginBottom: 24 },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: "800",
    marginTop: 20,
    marginBottom: 10,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    backgroundColor: COLORS.card,
    borderRadius: 500,
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: "#3e3e3e",
  },
  chipOn: { backgroundColor: COLORS.green, borderColor: COLORS.green },
  chipText: { color: COLORS.text, fontWeight: "600", fontSize: 14 },
  chipTextOn: { color: "#000" },
  input: {
    backgroundColor: "#1f1f1f",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: COLORS.text,
    fontSize: 16,
  },
  hint: { color: COLORS.subtext, fontSize: 12, marginTop: 6 },
  error: { color: "#f87171", fontSize: 13, marginTop: 12 },
  btnPrimary: {
    backgroundColor: COLORS.green,
    borderRadius: 500,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 28,
  },
  btnPrimaryText: { color: "#000", fontWeight: "800", fontSize: 16 },
  btnGhost: { alignItems: "center", paddingVertical: 14, marginTop: 4 },
  btnGhostText: { color: COLORS.subtext, fontWeight: "700", fontSize: 14 },
});
