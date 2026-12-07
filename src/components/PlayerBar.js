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
import ProgressBar from "./ProgressBar";
import { COLORS } from "../theme";

const format = (ms) => {
  const s = Math.floor((ms || 0) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export default function PlayerBar() {
  const navigation = useNavigation();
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
    return <View style={styles.bar} />;
  }
  const isLiked = !!liked[track.id];

  return (
    <View style={styles.bar}>
      <TouchableOpacity
        style={styles.left}
        onPress={() => navigation.navigate("NowPlaying")}
      >
        <Image source={{ uri: track.cover }} style={styles.cover} />
        <View style={styles.leftInfo}>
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
            size={20}
            color={isLiked ? COLORS.green : COLORS.subtext}
          />
        </TouchableOpacity>
      </TouchableOpacity>

      <View style={styles.center}>
        <View style={styles.controls}>
          <TouchableOpacity onPress={toggleShuffle}>
            <Ionicons
              name="shuffle"
              size={18}
              color={shuffle ? COLORS.green : COLORS.subtext}
            />
          </TouchableOpacity>
          <TouchableOpacity onPress={previous}>
            <Ionicons name="play-skip-back" size={22} color={COLORS.text} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.playBtn} onPress={togglePlay}>
            <Ionicons
              name={isPlaying ? "pause" : "play"}
              size={20}
              color="#000"
            />
          </TouchableOpacity>
          <TouchableOpacity onPress={next}>
            <Ionicons name="play-skip-forward" size={22} color={COLORS.text} />
          </TouchableOpacity>
          <TouchableOpacity onPress={cycleRepeat}>
            <Ionicons
              name="repeat"
              size={18}
              color={repeat !== "off" ? COLORS.green : COLORS.subtext}
            />
          </TouchableOpacity>
        </View>
        <View style={styles.progressRow}>
          <Text style={styles.time}>{format(position)}</Text>
          <View style={styles.progressWrap}>
            <ProgressBar
              value={position}
              maximum={duration || 1}
              onSeek={(v) => seekTo(v)}
            />
          </View>
          <Text style={styles.time}>{format(duration)}</Text>
        </View>
      </View>

      <View style={styles.right}>
        <Ionicons
          name={isLocal ? "musical-notes" : "logo-youtube"}
          size={18}
          color={COLORS.subtext}
        />
        <Ionicons name="volume-high" size={20} color={COLORS.subtext} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 90,
    backgroundColor: COLORS.sidebar,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#282828",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    gap: 16,
  },
  left: { flexDirection: "row", alignItems: "center", width: "30%", gap: 12 },
  cover: { width: 56, height: 56, borderRadius: 4, backgroundColor: COLORS.card },
  leftInfo: { flex: 1 },
  title: { color: COLORS.text, fontSize: 14, fontWeight: "600" },
  artist: { color: COLORS.subtext, fontSize: 12, marginTop: 2 },
  center: { flex: 1, alignItems: "center" },
  controls: { flexDirection: "row", alignItems: "center", gap: 20 },
  playBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.text,
    alignItems: "center",
    justifyContent: "center",
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    width: "100%",
    maxWidth: 560,
    marginTop: 2,
  },
  progressWrap: { flex: 1 },
  time: { color: COLORS.subtext, fontSize: 11, width: 36, textAlign: "center" },
  right: { width: "30%", flexDirection: "row", justifyContent: "flex-end", gap: 16 },
});
