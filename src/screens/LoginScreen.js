import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from "react-native";
import { onAuthStateChanged } from "firebase/auth";
import { auth, configured } from "../services/firebase";
import { createAccount, signIn, logOut } from "../services/search";
import Logo from "../components/Logo";
import Pressable from "../components/Pressable";
import { COLORS } from "../theme";

export default function LoginScreen({ navigation }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [user, setUser] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!configured || !auth) return;
    const unsub = onAuthStateChanged(auth, setUser);
    return unsub;
  }, []);

  const submit = async (mode) => {
    setError("");
    setBusy(true);
    try {
      if (mode === "signup") await createAccount(email.trim(), password, name.trim());
      else await signIn(email.trim(), password);
    } catch (e) {
      setError(e.message || "Erreur de connexion");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
        <Text style={styles.backText}>← Retour</Text>
      </TouchableOpacity>
      <View style={styles.logoRow}>
        <Logo size={48} />
        <Text style={styles.title}>Ustify</Text>
      </View>

      {!configured && (
        <Text style={styles.warn}>
          Firebase non configuré : renseignez firebaseConfig.js avec les clés
          de votre projet Firebase pour activer les comptes.
        </Text>
      )}

      {user ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Connecté</Text>
          <Text style={styles.cardText}>{user.email}</Text>
          <Pressable
            style={styles.btnSecondary}
            onPress={async () => { await logOut(); }}
          >
            <Text style={styles.btnSecondaryText}>Se déconnecter</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.card}>
          <TextInput
            style={styles.input}
            placeholder="Nom (inscription)"
            placeholderTextColor={COLORS.subtext}
            value={name}
            onChangeText={setName}
          />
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
          <Pressable
            style={styles.btnPrimary}
            onPress={() => submit("signin")}
          >
            <Text style={styles.btnPrimaryText}>
              {busy ? "…" : "Se connecter"}
            </Text>
          </Pressable>
          <Pressable
            style={styles.btnSecondary}
            onPress={() => submit("signup")}
          >
            <Text style={styles.btnSecondaryText}>Créer un compte</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 24, paddingTop: 60 },
  back: { marginBottom: 16 },
  backText: { color: COLORS.subtext, fontSize: 15 },
  logoRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 24 },
  title: { color: COLORS.text, fontSize: 30, fontWeight: "800" },
  warn: {
    color: "#e0a030",
    backgroundColor: "rgba(224,160,48,0.12)",
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    fontSize: 13,
  },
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
});
