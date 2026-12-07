import React, { useRef } from "react";
import { Animated, TouchableOpacity } from "react-native";

export default function Pressable({ children, onPress, style, ...rest }) {
  const scale = useRef(new Animated.Value(1)).current;

  const down = () =>
    Animated.spring(scale, {
      toValue: 0.95,
      useNativeDriver: true,
      speed: 40,
      bounciness: 4,
    }).start();
  const up = () =>
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 40,
      bounciness: 4,
    }).start();

  return (
    <TouchableOpacity
      activeOpacity={1}
      onPress={onPress}
      onPressIn={down}
      onPressOut={up}
      style={style}
      {...rest}
    >
      <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>
    </TouchableOpacity>
  );
}
