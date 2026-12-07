import React from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { usePlayer } from "../context/PlayerContext";

export default function MiniPlayer() {
  const navigation = useNavigation();
  const { track, isPlaying, togglePlay, next, position, duration } = usePlayer();

  if (!track) return null;

  const progress = duration > 0 ? (position / duration) * 100 : 0;

  return (
    <TouchableOpacity
      style={styles.container}
      activeOpacity={0.9}
      onPress={() => navigation.navigate("NowPlaying")}
    >
      <Image source={{ uri: track.cover }} style={styles.cover} />
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={1}>
          {track.title}
        </Text>
        <Text style={styles.artist} numberOfLines={1}>
          {track.artist}
        </Text>
      </View>
      <TouchableOpacity onPress={togglePlay} style={styles.btn}>
        <Ionicons
          name={isPlaying ? "pause" : "play"}
          size={26}
          color="#fff"
        />
      </TouchableOpacity>
      <TouchableOpacity onPress={next} style={styles.btn}>
        <Ionicons name="play-skip-forward" size={24} color="#fff" />
      </TouchableOpacity>
      <View style={styles.progress}>
        <View style={[styles.progressFill, { width: `${progress}%` }]} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#181818",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#282828",
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 10,
    width: "100%",
    maxWidth: 860,
    alignSelf: "center",
  },
  cover: { width: 44, height: 44, borderRadius: 4, backgroundColor: "#282828" },
  info: { flex: 1, marginLeft: 10 },
  title: { color: "#fff", fontSize: 14, fontWeight: "600" },
  artist: { color: "#b3b3b3", fontSize: 12, marginTop: 2 },
  btn: { padding: 6 },
  progress: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: "#333",
  },
  progressFill: { height: 2, backgroundColor: "#1ed760" },
});
