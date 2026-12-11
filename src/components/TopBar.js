import React, { useEffect, useState } from "react";
import { View, TouchableOpacity, Image, StyleSheet } from "react-native";
import Icon from "./Icon";
import { useNavigation } from "@react-navigation/native";
import { getUserProfile } from "../services/search";
import { COLORS } from "../theme";

// Barre supérieure façon Spotify desktop : flèches historique à gauche
// (pastilles noires translucides), notifications + avatar à droite.
export default function TopBar() {
  const navigation = useNavigation();
  const [profile, setProfile] = useState(null);
  useEffect(() => {
    getUserProfile().then(setProfile).catch(() => {});
  }, []);
  const canBack = navigation.canGoBack();
  return (
    <View style={styles.bar} pointerEvents="box-none">
      <View style={styles.left}>
        <TouchableOpacity
          style={[styles.circle, !canBack && styles.circleDisabled]}
          onPress={() => canBack && navigation.goBack()}
          disabled={!canBack}
        >
          <Icon name="chevron-back" size={22} color={canBack ? "#fff" : "#6a6a6a"} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.circle}
          onPress={() => navigation.navigate("Accueil")}
        >
          <Icon name="chevron-forward" size={22} color="#fff" />
        </TouchableOpacity>
      </View>
      <View style={styles.right}>
        <TouchableOpacity style={styles.circle}>
          <Icon name="bell" size={18} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.avatar}
          onPress={() => navigation.navigate("Profil")}
        >
          {profile?.photoURL ? (
            <Image source={{ uri: profile.photoURL }} style={styles.avatarImg} />
          ) : (
            <Icon name="person" size={18} color="#fff" />
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 64,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    zIndex: 20,
  },
  left: { flexDirection: "row", gap: 8 },
  right: { flexDirection: "row", alignItems: "center", gap: 12 },
  circle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.7)",
    alignItems: "center",
    justifyContent: "center",
  },
  circleDisabled: { opacity: 0.6 },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#535353",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarImg: { width: 32, height: 32, borderRadius: 16 },
});
