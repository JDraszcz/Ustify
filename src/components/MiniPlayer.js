import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  Animated,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { usePlayer } from "../context/PlayerContext";
import PlayingIndicator from "./PlayingIndicator";
import { COLORS } from "../theme";

export default function MiniPlayer() {
  const navigation = useNavigation();
  const { track, isPlaying, togglePlay, next, position, duration } = usePlayer();
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(slide, {
      toValue: track ? 1 : 0,
      useNativeDriver: true,
      speed: 12,
      bounciness: 6,
    }).start();
  }, [!!track]);

  if (!track) return null;

  const progress = duration > 0 ? (position / duration) * 100 : 0;

  return (
    <Animated.View
      style={[
        styles.wrap,
        { transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [80, 0] }) }], opacity: slide },
      ]}
    >
      <TouchableOpacity
        style={styles.container}
        activeOpacity={0.95}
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
        <TouchableOpacity onPress={togglePlay} style={styles.btn} hitSlop={8}>
          {isPlaying ? (
            <PlayingIndicator size={16} color={COLORS.text} />
          ) : (
            <Ionicons name="play" size={22} color="#fff" />
          )}
        </TouchableOpacity>
        <TouchableOpacity onPress={next} style={styles.btn} hitSlop={8}>
          <Ionicons name="play-skip-forward" size={20} color="#fff" />
        </TouchableOpacity>
        <View style={styles.progress}>
          <View style={[styles.progressFill, { width: `${progress}%` }]} />
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 8,
    paddingBottom: 4,
    backgroundColor: "transparent",
  },
  container: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2a2a2a",
    borderRadius: 8,
    padding: 8,
    paddingBottom: 12,
    shadowColor: "#000",
    shadowOpacity: 0.4,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  cover: { width: 44, height: 44, borderRadius: 6, backgroundColor: "#333" },
  info: { flex: 1, marginLeft: 10 },
  title: { color: "#fff", fontSize: 14, fontWeight: "600" },
  artist: { color: COLORS.subtext, fontSize: 12, marginTop: 2 },
  btn: { padding: 6 },
  progress: {
    position: "absolute",
    bottom: 0,
    left: 8,
    right: 8,
    height: 2,
    borderRadius: 1,
    backgroundColor: "rgba(255,255,255,0.25)",
    overflow: "hidden",
  },
  progressFill: { height: 2, backgroundColor: "#fff" },
});
