import { Platform } from "react-native";

// Sur le web il n'existe pas de module d'animation natif (RCTAnimation est un
// module natif iOS/Android) : react-native-web retombe alors en animation JS
// avec un avertissement. On force donc le pilote JS sur web et le natif ailleurs.
export const NATIVE_DRIVER = Platform.OS !== "web";
