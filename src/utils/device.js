// Détection du type d'appareil et du système d'exploitation (web)
export function isMobileDevice() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua);
}

export function getOS() {
  if (typeof navigator === "undefined") return "windows";
  const ua = navigator.userAgent || "";
  const p = (navigator.platform || "") + " " + ua;
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  if (/Mac/i.test(p)) return "mac";
  if (/Linux/i.test(p)) return "linux";
  return "windows";
}

export const OS_LABELS = {
  windows: "Windows",
  mac: "macOS",
  linux: "Linux",
};
