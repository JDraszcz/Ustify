import React from "react";
import { View, Text, Image, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { usePlayer } from "../context/PlayerContext";

export default function TrackRow({ track, queue, index }) {
  const { playTrackAt, track: current, isPlaying } = usePlayer();
  const isCurrent = current?.id === track.id;

  return (
    <TouchableOpacity
      style={styles.row}
      onPress={() => playTrackAt(index, queue)}
      activeOpacity={0.7}
    >
      <Image source={{ uri: track.cover }} style={styles.cover} />
      <View style={styles.info}>
        <Text
          style={[styles.title, isCurrent && { color: "#1ed760" }]}
          numberOfLines={1}
        >
          {track.title}
        </Text>
        <View style={styles.subRow}>
          {!track.downloaded && (
            <Ionicons name="logo-youtube" size={12} color="#aaa" />
          )}
          <Text style={styles.artist} numberOfLines={1}>
            {track.artist}
          </Text>
        </View>
      </View>
      {isCurrent && isPlaying ? (
        <Ionicons name="pause" size={22} color="#1ed760" />
      ) : (
        <Ionicons name="play" size={22} color="#fff" />
      )}
    </TouchableOpacity>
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
  artist: { color: "#b3b3b3", fontSize: 13, marginLeft: 4 },
});
