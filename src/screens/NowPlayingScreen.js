import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  Animated,
  StyleSheet,
  Dimensions,
  StatusBar,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { usePlayer } from "../context/PlayerContext";
import ProgressBar from "../components/ProgressBar";
import Pressable from "../components/Pressable";

const { width } = Dimensions.get("window");

const format = (ms) => {
  const s = Math.floor((ms || 0) / 1000);
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
};

export default function NowPlayingScreen({ navigation }) {
  const {
    track,
    isPlaying,
    position,
    duration,
    shuffle,
    repeat,
    liked,
    isLocal,
    togglePlay,
    seekTo,
    next,
    previous,
    toggleShuffle,
    cycleRepeat,
    toggleLike,
  } = usePlayer();

  if (!track) {
    return (
      <View style={styles.empty}>
        <Text style={{ color: "#b3b3b3" }}>Aucune musique en cours</Text>
      </View>
    );
  }

  const isLiked = !!liked[track.id];
  const artSize = Math.min(width * 0.82, 440);
  const artAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(artAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 10,
      bounciness: 5,
    }).start();
  }, [track?.id]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <Image source={{ uri: track.cover }} style={styles.background} />
      <LinearGradient
        colors={["rgba(0,0,0,0.15)", "rgba(0,0,0,0.55)", "#121212"]}
        style={StyleSheet.absoluteFill}
      />

      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.headerBtn}
        >
          <Ionicons name="chevron-down" size={30} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>EN COURS DE LECTURE</Text>
        <TouchableOpacity style={styles.headerBtn}>
          <Ionicons name="ellipsis-horizontal" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={styles.artworkWrap}>
        <Animated.Image
          source={{ uri: track.cover }}
          style={[
            styles.artwork,
            {
              width: artSize,
              height: artSize,
              opacity: artAnim,
              transform: [
                {
                  scale: artAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.85, 1],
                  }),
                },
              ],
            },
          ]}
        />
      </View>

      <View style={styles.lower}>
      <View style={styles.meta}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>
            {track.title}
          </Text>
          <Text style={styles.artist} numberOfLines={1}>
            {track.artist}
          </Text>
        </View>
        <TouchableOpacity onPress={() => toggleLike(track.id)}>
          <Ionicons
            name={isLiked ? "heart" : "heart-outline"}
            size={28}
            color={isLiked ? "#1ed760" : "#fff"}
          />
        </TouchableOpacity>
      </View>

      <View style={styles.progressWrap}>
        <ProgressBar
          value={position}
          maximum={duration || 1}
          onSeek={(v) => seekTo(v)}
        />
        <View style={styles.times}>
          <Text style={styles.time}>{format(position)}</Text>
          <Text style={styles.time}>{format(duration)}</Text>
        </View>
      </View>

      <View style={styles.controls}>
        <Pressable onPress={toggleShuffle}>
          <Ionicons
            name="shuffle"
            size={26}
            color={shuffle ? "#1ed760" : "#b3b3b3"}
          />
        </Pressable>
        <Pressable onPress={previous}>
          <Ionicons name="play-skip-back" size={36} color="#fff" />
        </Pressable>
        <Pressable style={styles.playBtn} onPress={togglePlay}>
          <Ionicons
            name={isPlaying ? "pause" : "play"}
            size={40}
            color="#000"
          />
        </Pressable>
        <Pressable onPress={next}>
          <Ionicons name="play-skip-forward" size={36} color="#fff" />
        </Pressable>
        <Pressable onPress={cycleRepeat}>
          <View>
            <Ionicons
              name="repeat"
              size={26}
              color={repeat !== "off" ? "#1ed760" : "#b3b3b3"}
            />
            {repeat === "one" && (
              <Text style={styles.repeatOne}>1</Text>
            )}
          </View>
        </Pressable>
      </View>

      <View style={styles.source}>
        <Ionicons
          name={isLocal ? "musical-notes" : "logo-youtube"}
          size={14}
          color="#b3b3b3"
        />
        <Text style={styles.sourceText}>
          {isLocal
            ? "Lecture depuis le téléchargement local"
            : "Lecture en streaming via YouTube"}
        </Text>
      </View>

      <View style={styles.bottomIcons}>
        <Ionicons name="phone-portrait-outline" size={22} color="#b3b3b3" />
        <Ionicons name="share-outline" size={22} color="#b3b3b3" />
      </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#121212" },
  empty: {
    flex: 1,
    backgroundColor: "#121212",
    alignItems: "center",
    justifyContent: "center",
  },
  background: {
    ...StyleSheet.absoluteFillObject,
    width,
    height: "100%",
    resizeMode: "cover",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingTop: 48,
    paddingBottom: 8,
  },
  headerBtn: { padding: 6 },
  headerTitle: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
  },
  artworkWrap: {
    alignItems: "center",
    marginTop: 24,
    marginBottom: 28,
  },
  lower: { width: "100%", maxWidth: 560, alignSelf: "center" },
  artwork: {
    borderRadius: 8,
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
  },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  title: { color: "#fff", fontSize: 24, fontWeight: "700" },
  artist: { color: "#d9d9d9", fontSize: 18, marginTop: 4 },
  progressWrap: { paddingHorizontal: 24, marginTop: 24 },
  times: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: -4,
  },
  time: { color: "#d9d9d9", fontSize: 12 },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingHorizontal: 24,
    marginTop: 16,
  },
  playBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  repeatOne: {
    position: "absolute",
    top: -4,
    right: -2,
    color: "#1ed760",
    fontSize: 11,
    fontWeight: "700",
  },
  source: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
    gap: 6,
  },
  sourceText: { color: "#b3b3b3", fontSize: 12 },
  bottomIcons: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 28,
    marginTop: 18,
  },
});
