import React from "react";
import { View, Text, Modal, TouchableOpacity, StyleSheet, Platform } from "react-native";
import Icon from "./Icon";
import { getOS, OS_LABELS } from "../utils/device";
import { COLORS } from "../theme";

const OPTIONS = [
  { os: "windows", file: "/ustify-windows.zip", label: "Windows", icon: "logo-windows" },
  { os: "mac", file: "/ustify-mac.zip", label: "macOS", icon: "logo-apple" },
  { os: "linux", file: "/ustify-linux.zip", label: "Linux", icon: "terminal" },
];

// Modale d'installation sur ORDINATEUR : demande Windows / macOS / Linux.
// (Sur téléphone, c'est le téléchargement de l'APK qui est proposé.)
export default function InstallModal({ visible, onClose }) {
  const detected = getOS();
  const download = (file) => {
    if (Platform.OS === "web") {
      try { window.open(file, "_blank"); } catch (e) { /* non bloquant : on ignore */ }
      const a = document.createElement("a");
      a.href = file;
      a.download = file.split("/").pop();
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity
        style={styles.backdrop}
        activeOpacity={1}
        onPress={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <View style={styles.sheet}>
          <Text style={styles.title}>Installer Ustify sur ordinateur</Text>
          <Text style={styles.sub}>
            Choisissez votre système : l'application installée charge toujours la
            dernière version en ligne, les mises à jour sont automatiques.
          </Text>
          {OPTIONS.map((o) => (
            <TouchableOpacity
              key={o.os}
              style={[styles.row, detected === o.os && styles.rowDetected]}
              onPress={() => download(o.file)}
            >
              <Icon name={o.icon} size={26} color={COLORS.text} />
              <View style={{ flex: 1, marginLeft: 14 }}>
                <Text style={styles.rowTitle}>
                  {o.label}
                  {detected === o.os ? "  (détecté)" : ""}
                </Text>
              </View>
              <Icon name="download-outline" size={20} color={COLORS.green} />
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Text style={styles.closeText}>Fermer</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
  },
  sheet: {
    width: "90%",
    maxWidth: 460,
    backgroundColor: "#282828",
    borderRadius: 12,
    padding: 20,
  },
  title: { color: COLORS.text, fontSize: 18, fontWeight: "800" },
  sub: { color: COLORS.subtext, fontSize: 13, marginTop: 6, marginBottom: 12 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 8,
    backgroundColor: "#181818",
    marginTop: 8,
  },
  rowDetected: { borderWidth: 1, borderColor: COLORS.green },
  rowTitle: { color: COLORS.text, fontSize: 15, fontWeight: "700" },
  closeBtn: { alignSelf: "center", marginTop: 14, padding: 8 },
  closeText: { color: COLORS.subtext, fontSize: 14, fontWeight: "700" },
});
