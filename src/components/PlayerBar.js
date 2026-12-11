import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  Animated,
  StyleSheet,
} from "react-native";
import Icon from "./Icon";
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
    displayedTrack,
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
    volume,
    setVolume,
  } = usePlayer();

  // Morceau affiché : uniquement celui réellement lancé (transition animée)
  const shown = displayedTrack || track;
  // Slide horizontal au changement de morceau
  const slideX = useRef(new Animated.Value(1)).current;
  const prevId = useRef(null);
  useEffect(() => {
    if (shown && prevId.current && prevId.current !== shown.id) {
      slideX.setValue(0);
      Animated.timing(slideX, {
        toValue: 1,
        duration: 280,
        useNativeDriver: false,
      }).start();
    }
    prevId.current = shown?.id;
  }, [shown?.id]);

  if (!shown) {
    return <View style={styles.bar} />;
  }
  const isLiked = !!liked[shown.id];

  return (
    <View style={styles.bar}>
      <TouchableOpacity
        style={styles.left}
        onPress={() => navigation.navigate("NowPlaying")}
      >
        <Animated.View
          style={{
            flexDirection: "row",
            alignItems: "center",
            flex: 1,
            minWidth: 0,
            gap: 12,
            opacity: slideX,
            transform: [
              { translateX: slideX.interpolate({ inputRange: [0, 1], outputRange: [36, 0] }) },
            ],
          }}
        >
          <Image source={{ uri: shown.cover }} style={styles.cover} />
          <View style={styles.leftInfo}>
            <Text style={styles.title} numberOfLines={1}>
              {shown.title}
            </Text>
            <Text style={styles.artist} numberOfLines={1}>
              {shown.artist}
            </Text>
          </View>
        </Animated.View>
        <TouchableOpacity onPress={() => toggleLike(shown.id)}>
          <Icon
            name={isLiked ? "heart" : "heart-outline"}
            size={20}
            color={isLiked ? COLORS.green : COLORS.subtext}
          />
        </TouchableOpacity>
      </TouchableOpacity>

      <View style={styles.center}>
        <View style={styles.controls}>
          <TouchableOpacity onPress={toggleShuffle}>
            <Icon
              name="shuffle"
              size={16}
              color={shuffle ? COLORS.green : COLORS.subtext}
            />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => previous(true)}>
            <Icon name="play-skip-back" size={20} color={COLORS.text} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.playBtn} onPress={togglePlay}>
            <Icon
              name={isPlaying ? "pause" : "play"}
              size={16}
              color="#000"
            />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => next(true)}>
            <Icon name="play-skip-forward" size={20} color={COLORS.text} />
          </TouchableOpacity>
          <TouchableOpacity onPress={cycleRepeat}>
            <Icon
              name="repeat"
              size={16}
              color={repeat !== "off" ? COLORS.green : COLORS.subtext}
            />
          </TouchableOpacity>
        </View>
        <View style={styles.progressRow}>
          <Text style={styles.time}>{format(position)}</Text>
          <View style={styles.progressWrap}>
            <ProgressBar
              value={position}
              maximum={duration > 0 && isFinite(duration) ? duration : 0}
              onSeek={(v) => seekTo(v)}
            />
          </View>
          <Text style={styles.time}>{format(duration)}</Text>
        </View>
      </View>

      <View style={styles.right}>
        <TouchableOpacity
          onPress={() => setVolume(volume > 0 ? 0 : 1)}
          accessibilityLabel="Muet"
        >
          <Icon
            name="volume-high"
            size={20}
            color={volume === 0 ? "#5a5a5a" : COLORS.subtext}
          />
        </TouchableOpacity>
        <View style={styles.volSlider}>
          <ProgressBar
            value={Math.round(volume * 1000)}
            maximum={1000}
            onSeek={(v) => setVolume(v / 1000)}
          />
        </View>
        <TouchableOpacity
          onPress={() => {
            try {
              window.dispatchEvent(new CustomEvent("ustify:toggle-npv"));
            } catch (e) { /* non bloquant : on ignore */ }
          }}
          accessibilityLabel="File d'attente"
        >
          <Icon name="list" size={18} color={COLORS.subtext} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => navigation.navigate("NowPlaying")}>
          <Icon name="expand" size={18} color={COLORS.subtext} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 90,
    backgroundColor: "#121212",
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    gap: 16,
  },
  left: { flexDirection: "row", alignItems: "center", width: "30%", gap: 12, minWidth: 0 },
  cover: { width: 56, height: 56, borderRadius: 4, backgroundColor: COLORS.card },
  leftInfo: { flex: 1, minWidth: 0 },
  title: { color: COLORS.text, fontSize: 14, fontWeight: "600" },
  artist: { color: COLORS.subtext, fontSize: 12, marginTop: 2 },
  center: { flex: 1, alignItems: "center" },
  controls: { flexDirection: "row", alignItems: "center", gap: 18 },
  playBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.text,
    alignItems: "center",
    justifyContent: "center",
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    width: "100%",
    maxWidth: 600,
    marginTop: 4,
  },
  progressWrap: { flex: 1 },
  time: { color: COLORS.subtext, fontSize: 11, width: 36, textAlign: "center" },
  right: { width: "30%", flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 14 },
  volSlider: { width: 90 },
});
