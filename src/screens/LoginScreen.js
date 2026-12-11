import React, { useEffect, useRef, useState } from "react";

import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
  Platform,
} from "react-native";

import { onAuthStateChanged } from "firebase/auth";

import { auth, configured } from "../services/firebase";

import { createAccount, signIn, logOut, resetPassword } from "../services/search";

import Logo from "../components/Logo";

import Pressable from "../components/Pressable";

import { COLORS } from "../theme";

const NATIVE = Platform.OS !== "web";

export default function LoginScreen({ navigation, standalone }) {
  const [mode, setMode] = useState("choice"); // choice | signin | signup
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [user, setUser] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Animations d'entrée + pulsation du logo
  const fade = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(24)).current;
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, {
        toValue: 1,
        duration: 500,
        useNativeDriver: NATIVE,
      }),
      Animated.timing(slide, {
        toValue: 0,
        duration: 500,
        useNativeDriver: NATIVE,
      }),
    ]).start();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.08,
          duration: 1200,
          useNativeDriver: NATIVE,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1200,
          useNativeDriver: NATIVE,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  // Ré-anime à chaque changement de mode
  useEffect(() => {
    fade.setValue(0);
    slide.setValue(24);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 350, useNativeDriver: NATIVE }),
      Animated.timing(slide, { toValue: 0, duration: 350, useNativeDriver: NATIVE }),
    ]).start();
  }, [mode]);

  useEffect(() => {
    if (!configured || !auth) return;
    const unsub = onAuthStateChanged(auth, setUser);
    return unsub;
  }, []);

  const [resetMsg, setResetMsg] = useState("");

  const onForgot = async () => {
    setError("");
    setResetMsg("");
    if (!email.trim()) {
      setError("Saisis d'abord ton e-mail.");
      return;
    }
    const ok = await resetPassword(email);
    setResetMsg(
      ok
        ? "Email de réinitialisation envoyé à " + email.trim()
        : "Impossible d'envoyer l'email de réinitialisation."
    );
  };

  const submit = async (m) => {
    setError("");
    setBusy(true);
    try {
      if (m === "signup") await createAccount(email.trim(), password, name.trim());
      else await signIn(email.trim(), password);
    } catch (e) {
      setError(
        (e.code || e.message || "Erreur").replace("Firebase: ", "").replace(/\(.*\)/, "")
      );
    } finally {
      setBusy(false);
    }
  };

  const animStyle = {
    opacity: fade,
    transform: [{ translateY: slide }],
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {!standalone && (
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
          <Text style={styles.backText}>← Retour</Text>
        </TouchableOpacity>
      )}

      <View style={styles.logoRow}>
        <Animated.View style={{ transform: [{ scale: pulse }] }}>
          <Logo size={56} />
        </Animated.View>
        <Text style={styles.title}>Ustify</Text>
      </View>

      {user ? (
        <Animated.View style={[styles.card, animStyle]}>
          <Text style={styles.cardTitle}>Connecté</Text>
          <Text style={styles.cardText}>{user.email}</Text>
          <Pressable
            style={styles.btnSecondary}
            onPress={async () => {
              await logOut();
            }}
          >
            <Text style={styles.btnSecondaryText}>Se déconnecter</Text>
          </Pressable>
        </Animated.View>
      ) : mode === "choice" ? (
        <Animated.View style={[styles.card, animStyle]}>
          <Text style={styles.welcomeTitle}>Bienvenue</Text>
          <Text style={styles.welcomeSub}>
            Ta musique, tes playlists, tes recommandations.
          </Text>
          <Pressable style={styles.btnPrimary} onPress={() => setMode("signin")}>
            <Text style={styles.btnPrimaryText}>J'ai déjà un compte</Text>
          </Pressable>
          <Pressable
            style={styles.btnSecondary}
            onPress={() => setMode("signup")}
          >
            <Text style={styles.btnSecondaryText}>Créer un compte</Text>
          </Pressable>
        </Animated.View>
      ) : (
        <Animated.View style={[styles.card, animStyle]}>
          <Text style={styles.cardTitle}>
            {mode === "signup" ? "Créer un compte" : "Connexion"}
          </Text>
          {mode === "signup" && (
            <TextInput
              style={styles.input}
              placeholder="Nom"
              placeholderTextColor={COLORS.subtext}
              value={name}
              onChangeText={setName}
            />
          )}
          <TextInput
            style={styles.input}
            placeholder="E-mail"
            placeholderTextColor={COLORS.subtext}
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <TextInput
            style={styles.input}
            placeholder="Mot de passe"
            placeholderTextColor={COLORS.subtext}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {resetMsg ? <Text style={styles.resetMsg}>{resetMsg}</Text> : null}
          {mode === "signin" && (
            <Pressable onPress={onForgot}>
              <Text style={styles.forgotText}>Mot de passe oublié ?</Text>
            </Pressable>
          )}
          <Pressable
            style={styles.btnPrimary}
            onPress={() => submit(mode)}
          >
            <Text style={styles.btnPrimaryText}>
              {busy ? "…" : mode === "signup" ? "S'inscrire" : "Se connecter"}
            </Text>
          </Pressable>
          <Pressable style={styles.btnGhost} onPress={() => setMode("choice")}>
            <Text style={styles.btnGhostText}>← Choisir une autre option</Text>
          </Pressable>
        </Animated.View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 24, paddingTop: 70, paddingBottom: 40 },
  back: { marginBottom: 16 },
  backText: { color: COLORS.subtext, fontSize: 15 },
  logoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 28,
  },
  title: { color: COLORS.text, fontSize: 34, fontWeight: "800" },
  welcomeTitle: { color: COLORS.text, fontSize: 24, fontWeight: "800" },
  welcomeSub: { color: COLORS.subtext, fontSize: 15, marginTop: 6, marginBottom: 8 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: 20,
    gap: 12,
  },
  cardTitle: { color: COLORS.text, fontSize: 20, fontWeight: "800" },
  cardText: { color: COLORS.subtext, fontSize: 15, marginBottom: 8 },
  input: {
    backgroundColor: "#1f1f1f",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: COLORS.text,
    fontSize: 16,
  },
  error: { color: "#f87171", fontSize: 13 },
  btnPrimary: {
    backgroundColor: COLORS.green,
    borderRadius: 500,
    paddingVertical: 13,
    alignItems: "center",
  },
  btnPrimaryText: { color: "#000", fontWeight: "800", fontSize: 15 },
  btnSecondary: {
    borderWidth: 1,
    borderColor: "#3e3e3e",
    borderRadius: 500,
    paddingVertical: 12,
    alignItems: "center",
  },
  btnSecondaryText: { color: COLORS.text, fontWeight: "700", fontSize: 15 },
  forgotText: { color: COLORS.subtext, fontSize: 14, textDecorationLine: "underline" },
  resetMsg: { color: "#1a7f37", fontSize: 13 },
  btnGhost: { alignItems: "center", paddingVertical: 8 },
  btnGhostText: { color: COLORS.subtext, fontWeight: "600", fontSize: 13 },
});
