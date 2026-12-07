import React from "react";
import { View, Text, Image, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { usePlayer } from "../context/PlayerContext";
import Pressable from "./Pressable";
import PlayingIndicator from "./PlayingIndicator";
import { COLORS } from "../theme";

export default function TrackRow({ track, queue, index }) {
  const { playTrackAt, track: current, isPlaying } = usePlayer();
  const isCurrent = current?.id === track.id;

  return (
    <Pressable
      style={styles.row}
      onPress={() => playTrackAt(index, queue)}
    >
      <Image source={{ uri: track.cover }} style={styles.cover} />
      <View style={styles.info}>
        <Text
          style={[styles.title, isCurrent && { color: COLORS.green }]}
          numberOfLines={1}
        >
          {track.title}
        </Text>
        <View style={styles.subRow}>
          {!track.downloaded && (
            <Ionicons name="logo-youtube" size={12} color={COLORS.subtext} />
          )}
          <Text style={styles.artist} numberOfLines={1}>
            {track.artist}
          </Text>
        </View>
      </View>
      {isCurrent && isPlaying ? (
        <PlayingIndicator size={16} />
      ) : (
        <Ionicons
          name={isCurrent ? "pause" : "play"}
          size={20}
          color={isCurrent ? COLORS.green : "#fff"}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  cover: { width: 52, height: 52, borderRadius: 4, backgroundColor: "#282828" },
  info: { flex: 1, marginLeft: 12 },
  title: { color: "#fff", fontSize: 16, fontWeight: "600" },
  subRow: { flexDirection: "row", alignItems: "center", marginTop: 3 },
  artist: { color: COLORS.subtext, fontSize: 13, marginLeft: 4 },
});
