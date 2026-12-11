import React from "react";
import { TouchableOpacity, useWindowDimensions } from "react-native";
import Icon from "./Icon";
import { useMenu } from "../context/MenuContext";
import { COLORS } from "../theme";

export default function MenuButton() {
  const { openMenu } = useMenu();
  const { width } = useWindowDimensions();
  if (width >= 900) return null;
  return (
    <TouchableOpacity onPress={openMenu} hitSlop={12} style={{ padding: 4 }}>
      <Icon name="menu" size={28} color={COLORS.text} />
    </TouchableOpacity>
  );
}
