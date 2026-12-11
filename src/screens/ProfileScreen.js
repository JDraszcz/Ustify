import React, { useEffect, useRef, useState } from "react";

import {
  View,
  Text,
  ScrollView,
  Image,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Platform,
} from "react-native";

import Icon from "../components/Icon";

import Pressable from "../components/Pressable";

import { getUserProfile, saveUserProfile, logOut } from "../services/search";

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

const ARTIST_SUGGESTIONS = [
  "Daft Punk", "Ed Sheeran", "The Weeknd", "Dua Lipa", "Harry Styles",
  "Billie Eilish", "Aya Nakamura", "PNL", "Orelsan", "Angèle", "Stromae",
  "Taylor Swift", "Beyoncé", "Drake", "Kendrick Lamar", "Travis Scott",
  "SZA", "Bad Bunny", "Rosalía", "Coldplay", "Imagine Dragons", "Bruno Mars",
  "Adele", "Rihanna", "Post Malone", "Arctic Monkeys", "Lorde", "Queen",
];

export default function ProfileScreen({ navigation }) {
  const [profile, setProfile] = useState(null);
  const [name, setName] = useState("");
  const [photoURL, setPhotoURL] = useState("");
  const [photoInput, setPhotoInput] = useState("");
  const [genres, setGenres] = useState([]);
  const [artists, setArtists] = useState("");
  const [toast, setToast] = useState("");
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    getUserProfile().then((p) => {
      if (!p) return;
      setProfile(p);
      setName(p.displayName || "");
      setPhotoURL(p.photoURL || "");
      setGenres(p.genres || []);
      setArtists((p.artists || []).join(", "));
    });
  }, []);

  const showToast = (t) => {
    setToast(t);
    setTimeout(() => setToast(""), 2000);
  };

  const pickFile = () => {
    if (Platform.OS === "web" && fileRef.current) fileRef.current.click();
  };

  const onFile = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        const S = 160;
        c.width = S;
        c.height = S;
        const ctx = c.getContext("2d");
        const s = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, S, S);
        setPhotoURL(c.toDataURL("image/jpeg", 0.85));
        showToast("Photo chargée");
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(f);
  };

  const applyPhotoURL = () => {
    const u = photoInput.trim();
    if (u) {
      setPhotoURL(u);
      setPhotoInput("");
      showToast("Photo mise à jour");
    }
  };

  const toggleGenre = (g) =>
    setGenres((cur) =>
      cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g]
    );

  // Suggestions d'artistes cliquables, filtrées selon le texte en cours de saisie
  const artistsList = artists
    .split(",")
    .map((a) => a.trim())
    .filter(Boolean);
  const currentToken = (artists.split(",").pop() || "").trim().toLowerCase();
  const artistSuggestions = ARTIST_SUGGESTIONS.filter(
    (a) =>
      !artistsList.some((x) => x.toLowerCase() === a.toLowerCase()) &&
      (!currentToken || a.toLowerCase().includes(currentToken))
  ).slice(0, 12);

  const toggleArtist = (a) => {
    const has = artistsList.some((x) => x.toLowerCase() === a.toLowerCase());
    if (has) {
      setArtists(
        artistsList.filter((x) => x.toLowerCase() !== a.toLowerCase()).join(", ")
      );
    } else {
      setArtists([...artistsList, a].join(", "));
    }
  };

  const save = async () => {
    setSaving(true);
    await saveUserProfile({
      name: name.trim(),
      genres,
      artists: artists
        .split(",")
        .map((a) => a.trim())
        .filter(Boolean),
      photoURL,
    });
    setSaving(false);
    showToast("Profil enregistré");
  };

  return (
    <View style={styles.outer}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.back}
            onPress={() => navigation.goBack()}
          >
            <Icon name="chevron-back" size={26} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.title}>Profil</Text>
        </View>

        <View style={styles.avatarWrap}>
          {photoURL ? (
            <Image source={{ uri: photoURL }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.avatarPlaceholder]}>
              <Icon name="person" size={44} color={COLORS.subtext} />
            </View>
          )}
          <TouchableOpacity style={styles.changePhoto} onPress={pickFile}>
            <Icon name="create" size={16} color={COLORS.green} />
            <Text style={styles.changePhotoText}>Changer la photo</Text>
          </TouchableOpacity>
          {Platform.OS === "web" && (
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              style={{ display: "none" }}
              onChange={onFile}
            />
          )}
        </View>

        <Text style={styles.sectionTitle}>Photo de profil (URL)</Text>
        <View style={styles.urlRow}>
          <TextInput
            style={styles.input}
            placeholder="https://…"
            placeholderTextColor={COLORS.subtext}
            value={photoInput}
            onChangeText={setPhotoInput}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TouchableOpacity style={styles.urlBtn} onPress={applyPhotoURL}>
            <Text style={styles.urlBtnText}>Appliquer</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>Nom d'utilisateur</Text>
        <TextInput
          style={styles.input}
          placeholder="Ton nom"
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
                onPress={() => toggleGenre(g)}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>
                  {g}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>Tes artistes préférés</Text>
        <TextInput
          style={styles.input}
          placeholder="Séparés par des virgules"
          placeholderTextColor={COLORS.subtext}
          value={artists}
          onChangeText={setArtists}
        />
        <Text style={styles.suggestLabel}>Suggestions — touche pour ajouter :</Text>
        <View style={styles.chips}>
          {artistSuggestions.map((a) => {
            const on = artistsList.some(
              (x) => x.toLowerCase() === a.toLowerCase()
            );
            return (
              <Pressable
                key={a}
                style={[styles.chip, on && styles.chipOn]}
                onPress={() => toggleArtist(a)}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>
                  {on ? "✓ " : ""}
                  {a}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <TouchableOpacity
          style={styles.saveBtn}
          onPress={save}
          disabled={saving}
        >
          <Text style={styles.saveText}>
            {saving ? "Enregistrement…" : "Enregistrer"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={() => logOut().catch(() => {})}
        >
          <Icon name="log-out-outline" size={20} color={COLORS.subtext} />
          <Text style={styles.logoutText}>Se déconnecter</Text>
        </TouchableOpacity>
      </ScrollView>

      {toast ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: COLORS.bg },
  container: { width: "100%", maxWidth: 640, alignSelf: "center", flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 60,
    paddingBottom: 12,
  },
  back: { padding: 6 },
  title: { color: COLORS.text, fontSize: 28, fontWeight: "800" },
  avatarWrap: { alignItems: "center", marginTop: 12, gap: 10 },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: COLORS.card,
    borderWidth: 3,
    borderColor: COLORS.green,
  },
  avatarPlaceholder: { alignItems: "center", justifyContent: "center" },
  changePhoto: { flexDirection: "row", alignItems: "center", gap: 6 },
  changePhotoText: { color: COLORS.green, fontWeight: "700", fontSize: 14 },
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
  input: {
    marginHorizontal: 16,
    backgroundColor: COLORS.input,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: COLORS.text,
    fontSize: 15,
  },
  urlRow: { flexDirection: "row", gap: 8, marginHorizontal: 16 },
  urlRowInput: { flex: 1 },
  urlBtn: {
    backgroundColor: COLORS.green,
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: "center",
  },
  urlBtnText: { color: "#000", fontWeight: "800", fontSize: 14 },
  suggestLabel: {
    color: COLORS.subtext,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 10,
    marginBottom: 4,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 16,
  },
  chip: {
    backgroundColor: COLORS.card,
    borderRadius: 500,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "transparent",
  },
  chipOn: { backgroundColor: "rgba(30,215,96,0.16)", borderColor: COLORS.green },
  chipText: { color: COLORS.subtext, fontWeight: "600", fontSize: 14 },
  chipTextOn: { color: COLORS.green },
  saveBtn: {
    marginHorizontal: 16,
    marginTop: 28,
    backgroundColor: COLORS.green,
    borderRadius: 500,
    paddingVertical: 14,
    alignItems: "center",
  },
  saveText: { color: "#000", fontWeight: "800", fontSize: 16 },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginHorizontal: 16,
    marginTop: 16,
    paddingVertical: 12,
    borderRadius: 500,
    borderWidth: 1,
    borderColor: "#3a3a3a",
  },
  logoutText: { color: COLORS.subtext, fontWeight: "700", fontSize: 15 },
  toast: {
    position: "absolute",
    bottom: 110,
    left: 24,
    right: 24,
    backgroundColor: "#fff",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  toastText: { color: "#000", fontWeight: "700", fontSize: 14 },
});
