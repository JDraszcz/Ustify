import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { auth } from "../services/firebase";
import { downloadFromUrl } from "../services/localLibrary";
import {
  verifyAdminPassword,
  sendAdminPasswordReset,
  adminFetchUsers,
  adminFetchStats,
  adminFetchTracks,
  adminUpdateTrack,
  adminDeleteTrack,
  formatListenTime,
  formatDate,
  formatSize,
} from "../services/admin";

// Page d'administration sobre : accessible UNIQUEMENT via l'URL /admin,
// réservée aux comptes autorisés + vérification du mot de passe du compte.
export default function AdminScreen() {
  // --- Porte : mot de passe du compte connecté ---
  const [unlocked, setUnlocked] = useState(false);
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [resetSent, setResetSent] = useState(false);

  const submitPassword = async () => {
    setAuthBusy(true);
    setAuthError(null);
    const res = await verifyAdminPassword(password);
    setAuthBusy(false);
    if (res.ok) setUnlocked(true);
    else if (res.code === "auth/wrong-password" || res.code === "auth/invalid-credential" || res.code === "auth/invalid-login-credentials")
      setAuthError("Mot de passe incorrect.");
    else if (res.code === "auth/too-many-requests")
      setAuthError("Trop de tentatives, réessayez dans quelques minutes.");
    else if (res.code === "auth/network-request-failed")
      setAuthError("Problème de connexion, réessayez.");
    else if (res.code === "auth/user-not-found")
      setAuthError("Aucun compte Firebase pour cet email.");
    else
      setAuthError("Vérification impossible (" + (res.code || "erreur") + ").");
  };

  const onForgot = async () => {
    setAuthError(null);
    const ok = await sendAdminPasswordReset();
    setResetSent(ok);
    if (!ok) setAuthError("Impossible d'envoyer l'email de réinitialisation.");
  };

  if (!unlocked) {
    return (
      <View style={styles.gatePage}>
        <View style={styles.gateBox}>
          <Text style={styles.title}>Administration</Text>
          <Text style={styles.subtitle}>
            {auth?.currentUser?.email} — veuillez confirmer votre mot de passe
          </Text>
          <TextInput
            style={styles.input}
            placeholder="Mot de passe du compte"
            placeholderTextColor="#999999"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={submitPassword}
            autoFocus
          />
          {authError ? <Text style={styles.error}>{authError}</Text> : null}
          {resetSent ? (
            <Text style={styles.notice}>
              Email de réinitialisation envoyé à {auth?.currentUser?.email}
            </Text>
          ) : null}
          <TouchableOpacity
            style={styles.button}
            onPress={submitPassword}
            disabled={authBusy || !password}
          >
            <Text style={styles.buttonText}>
              {authBusy ? "Vérification…" : "Valider"}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onForgot} style={{ marginTop: 10 }}>
            <Text style={styles.link}>Mot de passe oublié ?</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return <AdminContent />;
}

function AdminContent() {
  const [users, setUsers] = useState(null);
  const [stats, setStats] = useState({});
  const [tracks, setTracks] = useState(null);
  const [error, setError] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({ title: "", artist: "", cover: "" });
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null);

  const [dlUrl, setDlUrl] = useState("");
  const [dlBusy, setDlBusy] = useState(false);
  const [dlMsg, setDlMsg] = useState(null);

  const doDownload = async () => {
    if (!dlUrl.trim() || dlBusy) return;
    setDlBusy(true);
    setDlMsg("Recherche des sources…");
    const res = await downloadFromUrl(dlUrl.trim(), (p) => {
      if (p.phase === "download") setDlMsg("Téléchargement de l'audio…");
      else if (p.phase === "encode") setDlMsg("Encodage…");
      else if (p.phase === "store") setDlMsg(`Stockage en base ${p.done}/${p.total}…`);
      else if (p.phase === "streams") setDlMsg("Recherche des sources…");
    });
    setDlBusy(false);
    if (res.error) setDlMsg("Erreur : " + res.error);
    else {
      setDlMsg(res.already ? "Déjà présent dans la bibliothèque." : `Téléchargé : ${res.title || res.id}`);
      setDlUrl("");
      load();
    }
  };

  const load = async () => {
    try {
      const [u, s, t] = await Promise.all([
        adminFetchUsers(),
        adminFetchStats(),
        adminFetchTracks(),
      ]);
      setUsers(u);
      setStats(s);
      setTracks(t);
    } catch (e) {
      setError("Impossible de charger les données.");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const flash = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2500);
  };

  const startEdit = (t) => {
    setEditingId(t.id);
    setEditForm({ title: t.title || "", artist: t.artist || "", cover: t.cover || "" });
  };

  const saveEdit = async (t) => {
    setBusyId(t.id);
    const patch = {
      title: editForm.title.trim() || t.title,
      artist: editForm.artist.trim() || t.artist,
      cover: editForm.cover.trim() || null,
    };
    const ok = await adminUpdateTrack(t.id, patch);
    setBusyId(null);
    if (ok) {
      setEditingId(null);
      flash("Morceau mis à jour.");
      load();
    } else {
      flash("Échec de la mise à jour.");
    }
  };

  const removeTrack = async (t) => {
    const ok = window.confirm(`Supprimer « ${t.title} » définitivement ?`);
    if (!ok) return;
    setBusyId(t.id);
    const done = await adminDeleteTrack(t.id);
    setBusyId(null);
    if (done) {
      flash("Morceau supprimé.");
      load();
    } else {
      flash("Échec de la suppression.");
    }
  };

  const emailByUid = {};
  (users || []).forEach((u) => {
    emailByUid[u.uid] = u.email || u.uid;
  });

  const sortedUsers = [...(users || [])].sort((a, b) => {
    const ta = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0;
    const tb = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : 0;
    return ta - tb;
  });

  const downloadedTracks = [...(tracks || [])].filter((t) => t.type === "downloaded");
  const importedTracks = [...(tracks || [])].filter((t) => t.type !== "downloaded");
  const sortedDownloaded = [...downloadedTracks].sort((a, b) => {
    const ta = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0;
    const tb = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : 0;
    return tb - ta;
  });
  const sortedTracks = [...importedTracks].sort((a, b) => {
    const ta = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0;
    const tb = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : 0;
    return tb - ta;
  });

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Administration</Text>
      <Text style={styles.subtitle}>Page réservée — accès restreint</Text>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <Text style={styles.section}>
        Utilisateurs{users ? ` (${users.length})` : "…"}
      </Text>
      {users === null && !error ? (
        <Text style={styles.loading}>Chargement…</Text>
      ) : null}
      {sortedUsers.map((u) => {
        const st = stats[u.uid] || {};
        return (
          <View key={u.uid} style={styles.row}>
            <View style={styles.rowMain}>
              <Text style={styles.rowTitle}>{u.displayName || "Sans nom"}</Text>
              <Text style={styles.rowSub}>{u.email || u.uid}</Text>
              <Text style={styles.rowSub}>Inscrit le {formatDate(u.createdAt)}</Text>
            </View>
            <Text style={styles.rowRight}>
              {formatListenTime(st.totalSeconds || 0)}
            </Text>
          </View>
        );
      })}

      <Text style={[styles.section, { marginTop: 32 }]}>Télécharger via URL YouTube</Text>
      <View style={styles.btnRow}>
        <TextInput
          style={[styles.input, { flex: 1, marginTop: 0 }]}
          placeholder="https://www.youtube.com/watch?v=…"
          placeholderTextColor="#999999"
          value={dlUrl}
          onChangeText={setDlUrl}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <TouchableOpacity
          style={[styles.button, styles.smallBtn, { marginTop: 0 }]}
          onPress={doDownload}
          disabled={dlBusy || !dlUrl.trim()}
        >
          <Text style={styles.buttonText}>{dlBusy ? "…" : "Télécharger"}</Text>
        </TouchableOpacity>
      </View>
      {dlMsg ? <Text style={styles.notice}>{dlMsg}</Text> : null}

      <Text style={[styles.section, { marginTop: 32 }]}>
        Titres téléchargés (bibliothèque locale){downloadedTracks ? ` (${downloadedTracks.length})` : "…"}
      </Text>
      {sortedDownloaded.map((t) => (
        <View key={t.id} style={styles.row}>
          <View style={styles.rowMain}>
            <Text style={styles.rowTitle}>{t.title || "Sans titre"}</Text>
            <Text style={styles.rowSub}>{t.artist || "Artiste inconnu"}{t.youtubeId ? `  •  ${t.youtubeId}` : ""}</Text>
            <Text style={styles.rowSub}>
              {formatSize(t.size)}
              {typeof t.chunks === "number" ? `  •  ${t.chunks} chunk(s)` : ""}
              {"  •  "}
              {formatDate(t.createdAt)}
            </Text>
            <View style={styles.btnRow}>
              <TouchableOpacity
                style={[styles.button, styles.smallBtn, styles.dangerBtn]}
                onPress={() => removeTrack(t)}
                disabled={busyId === t.id}
              >
                <Text style={styles.buttonText}>{busyId === t.id ? "…" : "Supprimer"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      ))}

      <Text style={[styles.section, { marginTop: 32 }]}>
        Musiques importées{sortedTracks ? ` (${sortedTracks.length})` : "…"}
      </Text>
      {tracks === null && !error ? (
        <Text style={styles.loading}>Chargement…</Text>
      ) : null}
      {sortedTracks.map((t) => (
        <View key={t.id} style={styles.row}>
          <View style={styles.rowMain}>
            {editingId === t.id ? (
              <View>
                <TextInput
                  style={styles.input}
                  placeholder="Titre"
                  placeholderTextColor="#999999"
                  value={editForm.title}
                  onChangeText={(v) => setEditForm((f) => ({ ...f, title: v }))}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Artiste"
                  placeholderTextColor="#999999"
                  value={editForm.artist}
                  onChangeText={(v) => setEditForm((f) => ({ ...f, artist: v }))}
                />
                <TextInput
                  style={styles.input}
                  placeholder="URL de la pochette"
                  placeholderTextColor="#999999"
                  value={editForm.cover}
                  onChangeText={(v) => setEditForm((f) => ({ ...f, cover: v }))}
                />
                <View style={styles.btnRow}>
                  <TouchableOpacity
                    style={[styles.button, styles.smallBtn]}
                    onPress={() => saveEdit(t)}
                    disabled={busyId === t.id}
                  >
                    <Text style={styles.buttonText}>
                      {busyId === t.id ? "…" : "Enregistrer"}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.button, styles.smallBtn, styles.ghostBtn]}
                    onPress={() => setEditingId(null)}
                  >
                    <Text style={[styles.buttonText, { color: "#111111" }]}>Annuler</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <>
                <Text style={styles.rowTitle}>{t.title || "Sans titre"}</Text>
                <Text style={styles.rowSub}>{t.artist || "Artiste inconnu"}</Text>
                <Text style={styles.rowSub}>
                  Importé par {emailByUid[t.uploadedBy] || t.uploadedBy || "—"}
                  {"  •  "}
                  {formatSize(t.size)}
                  {"  •  "}
                  {formatDate(t.createdAt)}
                  {typeof t.chunks === "number" ? `  •  ${t.chunks} chunk(s)` : ""}
                </Text>
                <View style={styles.btnRow}>
                  <TouchableOpacity
                    style={[styles.button, styles.smallBtn]}
                    onPress={() => startEdit(t)}
                  >
                    <Text style={styles.buttonText}>Modifier</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.button, styles.smallBtn, styles.dangerBtn]}
                    onPress={() => removeTrack(t)}
                    disabled={busyId === t.id}
                  >
                    <Text style={styles.buttonText}>
                      {busyId === t.id ? "…" : "Supprimer"}
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  gatePage: {
    flex: 1,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  gateBox: { width: "100%", maxWidth: 360 },
  page: { flex: 1, backgroundColor: "#ffffff" },
  content: { padding: 24, maxWidth: 860, width: "100%", alignSelf: "center" },
  title: { fontSize: 22, fontWeight: "700", color: "#111111" },
  subtitle: { fontSize: 13, color: "#777777", marginTop: 2, marginBottom: 20 },
  section: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111111",
    marginBottom: 8,
    marginTop: 8,
  },
  loading: { fontSize: 13, color: "#777777", paddingVertical: 12 },
  error: { fontSize: 13, color: "#b00020", paddingVertical: 8 },
  notice: { fontSize: 13, color: "#1a7f37", paddingVertical: 8 },
  link: { fontSize: 13, color: "#555555", textDecorationLine: "underline" },
  input: {
    borderWidth: 1,
    borderColor: "#cccccc",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: "#111111",
    backgroundColor: "#ffffff",
    marginTop: 8,
  },
  button: {
    backgroundColor: "#111111",
    borderRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 12,
    alignItems: "center",
  },
  buttonText: { color: "#ffffff", fontSize: 14, fontWeight: "600" },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 7, marginTop: 8 },
  ghostBtn: { backgroundColor: "#eeeeee" },
  dangerBtn: { backgroundColor: "#b00020" },
  btnRow: { flexDirection: "row", gap: 8 },
  row: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#e8e8e8",
  },
  rowMain: { flex: 1 },
  rowTitle: { fontSize: 14, fontWeight: "600", color: "#111111" },
  rowSub: { fontSize: 12, color: "#777777", marginTop: 2 },
  rowRight: { fontSize: 13, color: "#111111", fontVariant: ["tabular-nums"], alignSelf: "center" },
});
