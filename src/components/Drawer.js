import React, { useEffect, useRef } from "react";
import {
  View,
  Animated,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { useMenu } from "../context/MenuContext";
import { SidebarContent } from "./Sidebar";
import { COLORS } from "../theme";
import { NATIVE_DRIVER } from "../anim";

export default function Drawer() {
  const { open, closeMenu } = useMenu();
  const navigation = useNavigation();
  const x = useRef(new Animated.Value(-300)).current;
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(x, {
        toValue: open ? 0 : -300,
        useNativeDriver: NATIVE_DRIVER,
        speed: 14,
        bounciness: 4,
      }),
      Animated.timing(fade, {
        toValue: open ? 1 : 0,
        duration: 200,
        useNativeDriver: NATIVE_DRIVER,
      }),
    ]).start();
  }, [open]);

  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        styles.root,
        { pointerEvents: open ? "auto" : "none" },
      ]}
    >
      <Animated.View style={[styles.overlay, { opacity: fade }]}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={closeMenu}
        />
      </Animated.View>
      <Animated.View style={[styles.panel, { transform: [{ translateX: x }] }]}>
        <SidebarContent
          onNavigate={(name) => {
            closeMenu();
            navigation.navigate(name);
          }}
          onOpenPlaylist={(p) => {
            closeMenu();
            navigation.navigate("Playlist", { playlist: p });
          }}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { zIndex: 50, elevation: 50 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.6)" },
  panel: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: 280,
    backgroundColor: COLORS.sidebar,
    shadowColor: "#000",
    shadowOpacity: 0.6,
    shadowRadius: 24,
  },
});
