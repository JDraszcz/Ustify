import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  ScrollView,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { PLAYLISTS } from "../data/tracks";
import { COLORS } from "../theme";
import Logo from "./Logo";

const NAV = [
  { name: "Accueil", icon: "home" },
  { name: "Recherche", icon: "search" },
  { name: "Bibliothèque", icon: "library" },
];

export function SidebarContent({ onNavigate, active, setActive }) {
  return (
    <View style={styles.sidebar}>
      <View style={styles.logoRow}>
        <Logo size={32} />
        <Text style={styles.logoText}>Ustify</Text>
      </View>

      <View style={styles.nav}>
        {NAV.map((item) => (
          <TouchableOpacity
            key={item.name}
            style={styles.navItem}
            onPress={() => {
              setActive?.(item.name);
              onNavigate?.(item.name);
            }}
          >
            <Ionicons
              name={item.icon}
              size={26}
              color={active === item.name ? COLORS.text : COLORS.subtext}
            />
            <Text
              style={[
                styles.navText,
                active === item.name && { color: COLORS.text, fontWeight: "700" },
              ]}
            >
              {item.name}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.divider} />
      <Text style={styles.sectionTitle}>Vos playlists</Text>
      <ScrollView style={styles.playlists}>
        {PLAYLISTS.map((p) => (
          <TouchableOpacity key={p.id} style={styles.playlistRow}>
            <Image source={{ uri: p.cover }} style={styles.playlistCover} />
            <View style={{ flex: 1 }}>
              <Text style={styles.playlistName} numberOfLines={1}>
                {p.name}
              </Text>
              <Text style={styles.playlistSub}>Playlist · {p.count}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

export default function Sidebar() {
  const navigation = useNavigation();
  const [active, setActive] = useState("Accueil");
  return (
    <SidebarContent
      active={active}
      setActive={setActive}
      onNavigate={(name) => navigation.navigate(name)}
    />
  );
}

const styles = StyleSheet.create({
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
});
