import React, { useEffect, useRef } from "react";
import { Animated, Platform, TouchableOpacity, View } from "react-native";
import { NATIVE_DRIVER } from "../anim";

export default function Pressable({ children, onPress, onLongPress, style, ...rest }) {
  const scale = useRef(new Animated.Value(1)).current;
  const wrapRef = useRef(null);

  // Sur web, le clic droit (contextmenu) ouvre aussi le menu long-press :
  // TouchableOpacity ne forward pas onContextMenu, on écoute le DOM directement.
  useEffect(() => {
    if (Platform.OS !== "web" || !onLongPress) return;
    const el = wrapRef.current;
    if (!el || !el.addEventListener) return;
    const h = (e) => {
      e.preventDefault();
      onLongPress();
    };
    el.addEventListener("contextmenu", h);
    return () => el.removeEventListener("contextmenu", h);
  }, [onLongPress]);

  const down = () =>
    Animated.spring(scale, {
      toValue: 0.95,
      useNativeDriver: NATIVE_DRIVER,
      speed: 40,
      bounciness: 4,
    }).start();
  const up = () =>
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: NATIVE_DRIVER,
      speed: 40,
      bounciness: 4,
    }).start();

  return (
    <View ref={wrapRef} style={{ display: "contents" }}>
      <TouchableOpacity
        activeOpacity={1}
        onPress={onPress}
        onLongPress={onLongPress}
        onPressIn={down}
        onPressOut={up}
        {...rest}
      >
        <Animated.View style={[style, { transform: [{ scale }] }]}>
          {children}
        </Animated.View>
      </TouchableOpacity>
    </View>
  );
}
