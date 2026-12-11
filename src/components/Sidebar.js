import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  ScrollView,
  StyleSheet,
  Platform,
  Linking,
} from "react-native";

import Icon from "./Icon";

import { useNavigation, useNavigationState } from "@react-navigation/native";

import { COLORS } from "../theme";

import { logOut, getAllPlaylists } from "../services/search";

import Logo from "./Logo";

import InstallModal from "./InstallModal";

import { isMobileDevice } from "../utils/device";

// Navigation principale façon Spotify desktop : Accueil / Recherche / Bibliothèque
const NAV = [
  { name: "Accueil", icon: "home" },
  { name: "Recherche", icon: "search" },
  { name: "Bibliothèque", icon: "library" },
];

// --- Contenu du drawer MOBILE (ne pas modifier : version mobile inchangée) ---
const MOBILE_NAV = [
  { name: "Profil", icon: "person" },
  { name: "Paramètres", icon: "settings" },
];

export function SidebarContent({ onNavigate, onOpenPlaylist, active, setActive }) {
  const [playlists, setPlaylists] = useState([]);
  useEffect(() => {
    getAllPlaylists().then(setPlaylists).catch(() => setPlaylists([]));
  }, []);
  return (
    <View style={mobileStyles.sidebar}>
      <View style={mobileStyles.logoRow}>
        <Logo size={32} />
        <Text style={mobileStyles.logoText}>Ustify</Text>
      </View>
      <View style={mobileStyles.nav}>
        {MOBILE_NAV.map((item) => (
          <TouchableOpacity
            key={item.name}
            style={mobileStyles.navItem}
            onPress={() => {
              setActive?.(item.name);
              onNavigate?.(item.name);
            }}
          >
            <Icon
              name={item.icon}
              size={26}
              color={active === item.name ? COLORS.text : COLORS.subtext}
            />
            <Text
              style={[
                mobileStyles.navText,
                active === item.name && { color: COLORS.text, fontWeight: "700" },
              ]}
            >
              {item.name}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={mobileStyles.divider} />
      <Text style={mobileStyles.sectionTitle}>Vos playlists</Text>
      <ScrollView style={mobileStyles.playlists}>
        {playlists.map((p) => (
          <TouchableOpacity
            key={p.id}
            style={mobileStyles.playlistRow}
            onPress={() => onOpenPlaylist?.(p)}
          >
            <Image source={{ uri: p.cover }} style={mobileStyles.playlistCover} />
            <View style={{ flex: 1 }}>
              <Text style={mobileStyles.playlistName} numberOfLines={1}>
                {p.name}
              </Text>
              <Text style={mobileStyles.playlistSub}>
                Playlist · {(p.tracks || []).length}
                {p.shared ? " · Partagée" : ""}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
        {playlists.length === 0 && (
          <Text style={mobileStyles.empty}>Aucune playlist</Text>
        )}
      </ScrollView>
      <TouchableOpacity
        style={mobileStyles.apkRow}
        onPress={() => {
          const url = "https://ustify-a27ea.web.app/telecharger-ustify";
          if (Platform.OS === "web") {
            try { window.open(url, "_blank"); } catch (e) { Linking.openURL(url); }
          } else {
            Linking.openURL(url).catch(() => {});
          }
        }}
      >
        <Icon name="download-outline" size={22} color={COLORS.green} />
        <Text style={mobileStyles.apkText}>Télécharger l'APK (Android)</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={mobileStyles.logoutRow}
        onPress={() => logOut().catch(() => {})}
      >
        <Icon name="log-out-outline" size={22} color={COLORS.subtext} />
        <Text style={mobileStyles.logoutText}>Se déconnecter</Text>
      </TouchableOpacity>
    </View>
  );
}

const mobileStyles = StyleSheet.create({
  sidebar: {
    width: 280,
    flex: 1,
    backgroundColor: COLORS.sidebar,
    paddingTop: 24,
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  logoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingBottom: 20,
  },
  logoText: { color: COLORS.text, fontSize: 22, fontWeight: "800" },
  nav: { gap: 4 },
  navItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  navText: { color: COLORS.subtext, fontSize: 16, fontWeight: "600" },
  divider: {
    height: 1,
    backgroundColor: "#282828",
    marginVertical: 14,
    marginHorizontal: 12,
  },
  sectionTitle: {
    color: COLORS.subtext,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1,
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  playlists: { flex: 1 },
  playlistRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 8,
    borderRadius: 6,
  },
  playlistCover: {
    width: 48,
    height: 48,
    borderRadius: 4,
    backgroundColor: COLORS.card,
  },
  playlistName: { color: COLORS.text, fontSize: 15, fontWeight: "600" },
  playlistSub: { color: COLORS.subtext, fontSize: 13, marginTop: 2 },
  empty: { color: COLORS.subtext, fontSize: 13, padding: 8 },
  logoutRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#282828",
  },
  logoutText: { color: COLORS.subtext, fontSize: 14, fontWeight: "600" },
  apkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 8,
    marginTop: 8,
    backgroundColor: "rgba(30,215,96,0.12)",
  },
  apkText: { color: COLORS.green, fontSize: 14, fontWeight: "700" },
});

// Nom de la route la plus profonde (onglet courant)
function useCurrentRouteName() {
  return useNavigationState((state) => {
    let st = state;
    while (st && st.routes && st.routes[st.index] && st.routes[st.index].state) {
      st = st.routes[st.index].state;
    }
    return st && st.routes ? st.routes[st.index]?.name : undefined;
  });
}

export default function Sidebar() {
  const navigation = useNavigation();
  const active = useCurrentRouteName();
  const [playlists, setPlaylists] = useState([]);
  const [installOpen, setInstallOpen] = useState(false);
  // Téléphone = téléchargement de l'APK ; ordinateur = installeur Windows/Mac/Linux
  const mobile = isMobileDevice();

  useEffect(() => {
    getAllPlaylists().then(setPlaylists).catch(() => setPlaylists([]));
    const unsub = navigation.addListener("state", () => {
      getAllPlaylists().then(setPlaylists).catch(() => setPlaylists([]));
    });
    return unsub;
  }, [navigation]);

  return (
    <View style={styles.col}>
      {/* Panneau haut : logo + navigation */}
      <View style={styles.panelTop}>
        <TouchableOpacity
          style={styles.logoRow}
          onPress={() => navigation.navigate("Accueil")}
        >
          <Logo size={30} />
          <Text style={styles.logoText}>Ustify</Text>
        </TouchableOpacity>
        <View style={styles.nav}>
          {NAV.map((item) => {
            const isActive = active === item.name;
            return (
              <TouchableOpacity
                key={item.name}
                style={styles.navItem}
                onPress={() => navigation.navigate(item.name)}
              >
                <Icon
                  name={item.icon}
                  size={24}
                  color={isActive ? "#ffffff" : COLORS.subtext}
                />
                <Text
                  style={[styles.navText, isActive && styles.navTextActive]}
                >
                  {item.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Panneau bas : bibliothèque + playlists */}
      <View style={styles.panelBottom}>
        <View style={styles.libHeader}>
          <TouchableOpacity
            style={styles.libTitle}
            onPress={() => navigation.navigate("Bibliothèque")}
          >
            <Icon
              name="library"
              size={24}
              color={active === "Bibliothèque" ? "#ffffff" : COLORS.subtext}
            />
            <Text
              style={[
                styles.libTitleText,
                active === "Bibliothèque" && { color: "#ffffff" },
              ]}
            >
              Bibliothèque
            </Text>
          </TouchableOpacity>
          <View style={styles.libActions}>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => navigation.navigate("Bibliothèque")}
            >
              <Icon name="add" size={20} color={COLORS.subtext} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn}>
              <Icon name="chevron-forward" size={20} color={COLORS.subtext} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipsRow}
          contentContainerStyle={styles.chipsContent}
        >
          {["Playlists", "Artistes", "Albums"].map((c, i) => (
            <View key={c} style={[styles.chip, i === 0 && styles.chipActive]}>
              <Text style={[styles.chipText, i === 0 && styles.chipTextActive]}>
                {c}
              </Text>
            </View>
          ))}
        </ScrollView>

        <View style={styles.sortRow}>
          <Icon name="search" size={16} color={COLORS.subtext} />
          <Text style={styles.sortText}>Récents</Text>
          <Icon name="chevron-down" size={14} color={COLORS.subtext} />
        </View>

        <ScrollView style={styles.playlists} showsVerticalScrollIndicator={false}>
          {playlists.map((p) => (
            <TouchableOpacity
              key={p.id}
              style={styles.playlistRow}
              onPress={() => navigation.navigate("Playlist", { playlist: p })}
            >
              {p.cover ? (
                <Image source={{ uri: p.cover }} style={styles.playlistCover} />
              ) : (
                <View style={[styles.playlistCover, styles.playlistCoverPh]}>
                  <Icon name="musical-notes" size={20} color={COLORS.subtext} />
                </View>
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.playlistName} numberOfLines={1}>
                  {p.name}
                </Text>
                <Text style={styles.playlistSub} numberOfLines={1}>
                  Playlist · {(p.tracks || []).length}
                  {p.shared ? " · Partagée" : ""}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
          {playlists.length === 0 && (
            <Text style={styles.empty}>Aucune playlist</Text>
          )}
        </ScrollView>

        <View style={styles.bottomLinks}>
          {mobile ? (
            <TouchableOpacity
              style={styles.apkRow}
              onPress={() => {
                const url = "https://ustify-a27ea.web.app/telecharger-ustify";
                if (Platform.OS === "web") {
                  try { window.open(url, "_blank"); } catch (e) { Linking.openURL(url); }
                } else {
                  Linking.openURL(url).catch(() => {});
                }
              }}
            >
              <Icon name="download-outline" size={18} color={COLORS.subtext} />
              <Text style={styles.bottomText}>Télécharger l'APK (Android)</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.apkRow}
              onPress={() => setInstallOpen(true)}
            >
              <Icon name="download-outline" size={18} color={COLORS.subtext} />
              <Text style={styles.bottomText}>Installer l'application…</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.apkRow}
            onPress={() => logOut().catch(() => {})}
          >
            <Icon name="log-out-outline" size={18} color={COLORS.subtext} />
            <Text style={styles.bottomText}>Se déconnecter</Text>
          </TouchableOpacity>
        </View>
      </View>
      <InstallModal visible={installOpen} onClose={() => setInstallOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  col: { width: 280, gap: 8 },
  panelTop: {
    backgroundColor: "#121212",
    borderRadius: 8,
    padding: 16,
    paddingBottom: 8,
  },
  logoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 8,
    paddingBottom: 18,
  },
  logoText: { color: "#ffffff", fontSize: 20, fontWeight: "800" },
  nav: { gap: 2 },
  navItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 4,
  },
  navText: { color: COLORS.subtext, fontSize: 16, fontWeight: "700" },
  navTextActive: { color: "#ffffff" },
  panelBottom: {
    flex: 1,
    backgroundColor: "#121212",
    borderRadius: 8,
    padding: 12,
    paddingTop: 8,
  },
  libHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 8,
  },
  libTitle: { flexDirection: "row", alignItems: "center", gap: 14 },
  libTitleText: { color: COLORS.subtext, fontSize: 16, fontWeight: "700" },
  libActions: { flexDirection: "row", gap: 4 },
  iconBtn: { padding: 6 },
  chipsRow: { flexGrow: 0, marginHorizontal: 4 },
  chipsContent: { gap: 8, paddingVertical: 4 },
  chip: {
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 500,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  chipActive: { backgroundColor: "#ffffff" },
  chipText: { color: "#ffffff", fontSize: 13, fontWeight: "600" },
  chipTextActive: { color: "#000000" },
  sortRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  sortText: { color: COLORS.subtext, fontSize: 13, fontWeight: "600" },
  playlists: { flex: 1 },
  playlistRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 6,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  playlistCover: {
    width: 48,
    height: 48,
    borderRadius: 4,
    backgroundColor: COLORS.card,
  },
  playlistCoverPh: { alignItems: "center", justifyContent: "center" },
  playlistName: { color: "#ffffff", fontSize: 15, fontWeight: "600" },
  playlistSub: { color: COLORS.subtext, fontSize: 13, marginTop: 2 },
  empty: { color: COLORS.subtext, fontSize: 13, padding: 8 },
  bottomLinks: {
    borderTopWidth: 1,
    borderTopColor: "#282828",
    paddingTop: 6,
    marginTop: 6,
  },
  apkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  bottomText: { color: COLORS.subtext, fontSize: 13, fontWeight: "600" },
});
