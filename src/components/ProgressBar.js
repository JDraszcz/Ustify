import React, { useState } from "react";
import { View, TouchableOpacity, StyleSheet } from "react-native";

export default function ProgressBar({ value, maximum, onSeek }) {
  const [width, setWidth] = useState(1);
  const ratio = maximum > 0 ? Math.min(1, Math.max(0, value / maximum)) : 0;

  const handlePress = (e) => {
    const x = e.nativeEvent.locationX ?? e.nativeEvent.offsetX ?? 0;
    if (width > 0 && onSeek) onSeek((x / width) * maximum);
  };

  return (
    <TouchableOpacity
      activeOpacity={1}
      onPress={handlePress}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={styles.track}
    >
      <View style={[styles.fill, { width: `${ratio * 100}%` }]} />
      <View style={[styles.thumb, { left: `${ratio * 100}%` }]} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 24,
    width: "100%",
    justifyContent: "center",
  },
  fill: {
    height: 4,
    backgroundColor: "#fff",
    borderRadius: 2,
  },
  thumb: {
    position: "absolute",
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#fff",
    marginLeft: -6,
    top: 6,
  },
});
