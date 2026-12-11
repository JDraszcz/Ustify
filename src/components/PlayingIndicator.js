import React, { useEffect, useRef } from "react";
import { View, Animated, StyleSheet } from "react-native";
import { NATIVE_DRIVER } from "../anim";
import { COLORS } from "../theme";

export default function PlayingIndicator({ size = 16, color = COLORS.green }) {
  const bars = [
    useRef(new Animated.Value(0.3)).current,
    useRef(new Animated.Value(0.7)).current,
    useRef(new Animated.Value(0.45)).current,
  ];

  useEffect(() => {
    const anims = bars.map((v, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(v, {
            toValue: 1,
            duration: 320 + i * 110,
            useNativeDriver: NATIVE_DRIVER,
          }),
          Animated.timing(v, {
            toValue: 0.25,
            duration: 320,
            useNativeDriver: NATIVE_DRIVER,
          }),
        ])
      )
    );
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, []);

  return (
    <View style={[styles.row, { height: size }]}>
      {bars.map((v, i) => (
        <Animated.View
          key={i}
          style={[
            styles.bar,
            {
              width: Math.max(2, size / 5),
              height: size,
              backgroundColor: color,
              transform: [{ scaleY: v }],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  bar: {
    borderRadius: 1,
  },
});
