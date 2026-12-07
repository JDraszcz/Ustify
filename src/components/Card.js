import React from "react";
import { View, Text, Image, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Pressable from "./Pressable";
import { COLORS } from "../theme";

export default function Card({ cover, title, subtitle, onPress, size = 160 }) {
  return (
    <Pressable style={[styles.card, { width: size }]} onPress={onPress}>
      <View style={styles.coverWrap}>
        <Image
          source={{ uri: cover }}
          style={[styles.cover, { width: size, height: size }]}
        />
        <View style={styles.playFab}>
          <Ionicons name="play" size={20} color="#000" style={{ marginLeft: 2 }} />
        </View>
      </View>
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      <Text style={styles.subtitle} numberOfLines={2}>
        {subtitle}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { marginRight: 16 },
  coverWrap: { position: "relative" },
  cover: {
    borderRadius: 8,
    backgroundColor: COLORS.card,
    shadowColor: "#000",
    shadowOpacity: 0.4,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  playFab: {
    position: "absolute",
    right: 8,
    bottom: 8,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.green,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  title: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: "700",
    marginTop: 8,
  },
  subtitle: { color: COLORS.subtext, fontSize: 13, marginTop: 2 },
});
