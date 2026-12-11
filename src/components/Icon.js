import { Ionicons } from "@expo/vector-icons";

// Sur natif, on garde la police Ionicons d'expo.
export default function Icon({ name, size = 24, color = "#fff", style }) {
  return <Ionicons name={name} size={size} color={color} style={style} />;
}
