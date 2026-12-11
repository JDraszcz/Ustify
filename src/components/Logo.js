import React from "react";
import { View, StyleSheet } from "react-native";
import Icon from "./Icon";
import { COLORS } from "../theme";

export default function Logo({ size = 32 }) {
  return (
    <View
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
        },
      ]}
    >
      <Icon
        name="play"
        size={size * 0.55}
        color="#000"
        style={{ marginLeft: size * 0.07 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    backgroundColor: COLORS.green,
    alignItems: "center",
    justifyContent: "center",
  },
});
