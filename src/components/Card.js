import React from "react";
import { View, Text, Image, StyleSheet, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Pressable from "./Pressable";
import { COLORS } from "../theme";

export default function Card({ cover, title, subtitle, onPress, onLongPress, size = 160 }) {
  const { width } = useWindowDimensions();
  const wide = width >= 900; // carte façon Spotify desktop (panneau #181818) ; mobile inchangé
  const coverSize = wide ? size - 24 : size;
  return (
    <Pressable
      style={[styles.card, wide && styles.cardWide, { width: size }]}
      onPress={onPress}
      onLongPress={onLongPress}
    >
      <View style={styles.coverWrap}>
        <Image
          source={{ uri: cover }}
          style={[
            styles.cover,
            wide && styles.coverWide,
            { width: coverSize, height: coverSize, margin: wide ? 12 : 0 },
          ]}
        />
        <View style={[styles.playFab, wide && styles.playFabWide]}>
          <Ionicons
            name="play"
            size={wide ? 22 : 16}
            color="#000"
            style={{ marginLeft: 2 }}
          />
        </View>
      </View>
      <View style={wide && { paddingHorizontal: 12, paddingBottom: 12 }}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.subtitle} numberOfLines={2}>
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { marginRight: 16 },
  cardWide: {
    marginRight: 24,
    backgroundColor: "#181818",
    borderRadius: 8,
    paddingTop: 12,
  },
  coverWrap: { position: "relative" },
  cover: {
    borderRadius: 8,
    backgroundColor: COLORS.card,
    shadowColor: "#000",
    shadowOpacity: 0.4,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  coverWide: { borderRadius: 6, shadowOpacity: 0 },
  playFab: {
    position: "absolute",
    right: 6,
    bottom: 6,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.green,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  playFabWide: {
    right: 20,
    bottom: 20,
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  title: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: "700",
    marginTop: 8,
  },
  subtitle: { color: COLORS.subtext, fontSize: 13, marginTop: 2 },
});
