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
import { NATIVE_DRIVER } from "../anim";
import { usePlayer } from "../context/PlayerContext";
import PlayingIndicator from "./PlayingIndicator";
import { COLORS } from "../theme";

export default function MiniPlayer() {
  const navigation = useNavigation();
  const { track, displayedTrack, isPlaying, togglePlay, next, position, duration } = usePlayer();
  // Morceau affiché : uniquement celui qui est réellement lancé (animé), pas le futur morceau en chargement
  const shown = displayedTrack || track;
  const slide = useRef(new Animated.Value(0)).current;
  // Slide horizontal au changement de morceau
  const slideX = useRef(new Animated.Value(1)).current;
  const prevId = useRef(null);

  useEffect(() => {
    Animated.spring(slide, {
      toValue: track ? 1 : 0,
      useNativeDriver: NATIVE_DRIVER,
      speed: 12,
      bounciness: 6,
    }).start();
  }, [!!shown]);

  useEffect(() => {
    if (shown && prevId.current && prevId.current !== shown.id) {
      slideX.setValue(0);
      Animated.timing(slideX, {
        toValue: 1,
        duration: 280,
        useNativeDriver: NATIVE_DRIVER,
      }).start();
    }
    prevId.current = shown?.id;
  }, [shown?.id]);

  if (!shown) return null;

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
        <Animated.View
          style={{
            flexDirection: "row",
            alignItems: "center",
            flex: 1,
            minWidth: 0,
            opacity: slideX,
            transform: [
              { translateX: slideX.interpolate({ inputRange: [0, 1], outputRange: [36, 0] }) },
            ],
          }}
        >
          <Image source={{ uri: shown.cover }} style={styles.cover} />
          <View style={styles.info}>
            <Text style={styles.title} numberOfLines={1}>
              {shown.title}
            </Text>
            <Text style={styles.artist} numberOfLines={1}>
              {shown.artist}
            </Text>
          </View>
        </Animated.View>
        <TouchableOpacity onPress={togglePlay} style={styles.btn} hitSlop={8}>
          {isPlaying ? (
            <PlayingIndicator size={16} color={COLORS.text} />
          ) : (
            <Icon name="play" size={22} color="#fff" />
          )}
        </TouchableOpacity>
        <TouchableOpacity onPress={() => next(true)} style={styles.btn} hitSlop={8}>
          <Icon name="play-skip-forward" size={20} color="#fff" />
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
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 86,
    zIndex: 40,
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
