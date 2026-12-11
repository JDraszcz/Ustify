import React from "react";
import { View, Text, Image, StyleSheet, useWindowDimensions } from "react-native";

import { useNavigation } from "@react-navigation/native";
import Icon from "./Icon";
import { usePlayer } from "../context/PlayerContext";

import { useTrackMenu } from "../context/TrackMenuContext";
import Pressable from "./Pressable";
import PlayingIndicator from "./PlayingIndicator";
import { COLORS } from "../theme";

export default function TrackRow({ track, queue, index, extraMenuActions }) {
  const { playTrackAt, track: current, isPlaying } = usePlayer();
  const { open } = useTrackMenu();
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const isCurrent = current?.id === track.id;
  // Sur mobile, un clic sur un titre ouvre directement le lecteur plein écran
  const openPlayer = () => {
    playTrackAt(index, queue, true);
    if (width < 900) navigation.navigate("NowPlaying");
  };

  return (
    <Pressable
      style={styles.row}
      onPress={openPlayer}
      onLongPress={() => open(track, openPlayer, extraMenuActions)}
    >
      <Image source={{ uri: track.cover }} style={styles.cover} />
      <View style={[styles.info, { minWidth: 0 }]}>
        <Text
          style={[styles.title, isCurrent && { color: COLORS.green }]}
          numberOfLines={1}
        >
          {track.title}
        </Text>
        <View style={styles.subRow}>
          {!track.downloaded && (
            <Icon name="logo-youtube" size={12} color={COLORS.subtext} />
          )}
          <Text style={styles.artist} numberOfLines={1}>
            {track.artist}
          </Text>
        </View>
      </View>
      {isCurrent &&
        (isPlaying ? (
          <PlayingIndicator size={16} />
        ) : (
          <Icon name="pause" size={20} color={COLORS.green} />
        ))}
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
