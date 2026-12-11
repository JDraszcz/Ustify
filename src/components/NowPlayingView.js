import React, { useEffect, useRef, useState } from "react";
import { View, Text, Image, ScrollView, TouchableOpacity, StyleSheet, Animated } from "react-native";
import { NATIVE_DRIVER } from "../anim";
import Icon from "./Icon";
import { usePlayer } from "../context/PlayerContext";
import { useTrackMenu } from "../context/TrackMenuContext";
import { COLORS } from "../theme";

// Panneau droit façon Spotify desktop ("Now Playing View") : grande pochette,
// titre, artiste, like, puis la file d'attente.
export default function NowPlayingView() {
  const { track, displayedTrack, queue, index, playTrackAt, liked, toggleLike } = usePlayer();
  // Morceau affiché : uniquement celui réellement lancé (transition animée)
  const shown = displayedTrack || track;
  const slideX = useRef(new Animated.Value(1)).current;
  const prevShownId = useRef(null);
  useEffect(() => {
    if (shown && prevShownId.current && prevShownId.current !== shown.id) {
      slideX.setValue(0);
      Animated.timing(slideX, { toValue: 1, duration: 280, useNativeDriver: NATIVE_DRIVER }).start();
    }
    prevShownId.current = shown?.id;
  }, [shown?.id]);
  const [hidden, setHidden] = useState(false);
  const lastId = useRef(null);
  useEffect(() => {
    if (shown && shown.id !== lastId.current) {
      lastId.current = shown.id;
      setHidden(false);
    }
  }, [shown && shown.id]);
  // Bascule du panneau via l'icône "file d'attente" de la barre de lecture
  useEffect(() => {
    const h = () => setHidden((v) => !v);
    window.addEventListener("ustify:toggle-npv", h);
    return () => window.removeEventListener("ustify:toggle-npv", h);
  }, []);
  if (!shown || hidden) return null;
  const isLiked = !!liked[shown.id];
  return (
    <View style={styles.panel}>
      <View style={styles.header}>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {shown.title}
        </Text>
        <TouchableOpacity onPress={() => setHidden(true)} style={styles.closeBtn}>
          <Icon name="close" size={18} color={COLORS.subtext} />
        </TouchableOpacity>
      </View>
      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
        <Animated.View style={{ opacity: slideX, transform: [{ translateX: slideX.interpolate({ inputRange: [0, 1], outputRange: [36, 0] }) }] }}>
          <Image source={{ uri: shown.cover }} style={styles.cover} />
        </Animated.View>
        <Animated.Text style={[styles.title, { opacity: slideX, transform: [{ translateX: slideX.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }]} numberOfLines={2}>
          {shown.title}
        </Animated.Text>
        <Animated.Text style={[styles.artist, { opacity: slideX }]} numberOfLines={1}>
          {shown.artist}
        </Animated.Text>
        <View style={styles.actions}>
          <TouchableOpacity onPress={() => toggleLike(shown.id)}>
            <Icon
              name={isLiked ? "heart" : "heart-outline"}
              size={22}
              color={isLiked ? COLORS.green : COLORS.subtext}
            />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => openTrackMenu(shown, () => playTrackAt(index, undefined, true))}
          >
            <Icon name="ellipsis-horizontal" size={22} color={COLORS.subtext} />
          </TouchableOpacity>
        </View>
        <Text style={styles.queueTitle}>File d'attente</Text>
        {queue.map((t, i) => (
          <TouchableOpacity
            key={t.id + i}
            style={styles.qRow}
            onPress={() => playTrackAt(i, undefined, true)}
          >
            <Image source={{ uri: t.cover }} style={styles.qCover} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                style={[styles.qTitle, i === index && { color: COLORS.green }]}
                numberOfLines={1}
              >
                {t.title}
              </Text>
              <Text style={styles.qSub} numberOfLines={1}>
                {t.artist}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    width: 280,
    backgroundColor: "#121212",
    borderRadius: 8,
    padding: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  headerTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: "700",
    flex: 1,
    marginRight: 8,
  },
  closeBtn: { padding: 4 },
  cover: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 8,
    backgroundColor: COLORS.card,
  },
  title: { color: COLORS.text, fontSize: 18, fontWeight: "800", marginTop: 14 },
  artist: { color: COLORS.subtext, fontSize: 14, marginTop: 4 },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
    marginTop: 12,
    marginBottom: 8,
  },
  queueTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: "700",
    marginTop: 18,
    marginBottom: 8,
  },
  qRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 6,
  },
  qCover: { width: 40, height: 40, borderRadius: 4, backgroundColor: COLORS.card },
  qTitle: { color: COLORS.text, fontSize: 14, fontWeight: "600" },
  qSub: { color: COLORS.subtext, fontSize: 12, marginTop: 2 },
});
