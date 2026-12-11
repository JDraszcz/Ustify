import { NATIVE_DRIVER } from "../anim";
import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  Animated,
  PanResponder,
  StyleSheet,
  Dimensions,
  StatusBar,
  ScrollView,
  Share,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Icon from "../components/Icon";
import { usePlayer } from "../context/PlayerContext";
import { useTrackMenu } from "../context/TrackMenuContext";
import ProgressBar from "../components/ProgressBar";
import Pressable from "../components/Pressable";

const { width, height } = Dimensions.get("window");

const format = (ms) => {
  const s = Math.floor((ms || 0) / 1000);
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
};

export default function NowPlayingScreen({ navigation }) {
  const {
    track,
    displayedTrack,
    isPlaying,
    position,
    duration,
    shuffle,
    repeat,
    liked,
    isLocal,
    togglePlay,
    seekTo,
    next,
    previous,
    toggleShuffle,
    cycleRepeat,
    toggleLike,
    playTrackAt,
    index,
  } = usePlayer();
  const { open: openTrackMenu } = useTrackMenu();
  const openMenu = () => openTrackMenu(shown, () => playTrackAt(index, undefined, true));

  // Morceau affiché : uniquement celui réellement lancé (transition animée au lancement)
  const shown = displayedTrack || track;

  const isLiked = shown ? !!liked[shown.id] : false;
  // Pochette dimensionnée aussi selon la HAUTEUR : le bas de l'écran (contrôles)
  // n'est jamais coupé, même sur les petits écrans
  const artSize = Math.min(width * 0.82, height * 0.42, 440);
  const artAnim = useRef(new Animated.Value(0)).current;
  // Glisser à gauche = morceau suivant, à droite = précédent
  const dragX = useRef(new Animated.Value(0)).current;
  // Swipe tactile (web/WebView) : suivi via onTouchStart/onTouchEnd
  const touchStartX = useRef(null);
  const onTouchStart = (e) => {
    const t = e.nativeEvent?.touches?.[0] || e.touches?.[0];
    touchStartX.current = t ? t.clientX : null;
  };
  const onTouchEnd = (e) => {
    const sx = touchStartX.current;
    const t = e.nativeEvent?.changedTouches?.[0] || e.changedTouches?.[0];
    const ex = t ? t.clientX : null;
    if (sx != null && ex != null) {
      if (ex - sx < -60) next(true); // glisser à gauche = suivant
      else if (ex - sx > 60) previous(true); // glisser à droite = précédent
    }
    touchStartX.current = null;
  };
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (e, g) =>
        Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onPanResponderMove: (e, g) => {
        dragX.setValue(g.dx);
      },
      onPanResponderRelease: (e, g) => {
        if (g.dx < -60) next(true);
        else if (g.dx > 60) previous(true);
        Animated.spring(dragX, {
          toValue: 0,
          useNativeDriver: NATIVE_DRIVER,
          speed: 14,
          bounciness: 4,
        }).start();
      },
      onPanResponderTerminate: () => {
        Animated.spring(dragX, {
          toValue: 0,
          useNativeDriver: NATIVE_DRIVER,
        }).start();
      },
    })
  ).current;

  useEffect(() => {
    Animated.spring(artAnim, {
      toValue: 1,
      useNativeDriver: NATIVE_DRIVER,
      speed: 10,
      bounciness: 5,
    }).start();
  }, [shown?.id]);

  // AUCUN hook après ce return (règles de React : les hooks passent toujours avant)
  if (!shown) {
    return (
      <View style={styles.empty}>
        <Text style={{ color: "#b3b3b3" }}>Aucune musique en cours</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <Image source={{ uri: shown.cover }} style={styles.background} />
      <LinearGradient
        colors={["rgba(0,0,0,0.15)", "rgba(0,0,0,0.55)", "#121212"]}
        style={StyleSheet.absoluteFill}
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 28 }}
        showsVerticalScrollIndicator={false}
      >
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.headerBtn}
        >
          <Icon name="chevron-down" size={30} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>EN COURS DE LECTURE</Text>
        <TouchableOpacity style={styles.headerBtn} onPress={openMenu}>
          <Icon name="ellipsis-horizontal" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <View
        style={styles.artworkWrap}
        {...panResponder.panHandlers}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <Animated.Image
          source={{ uri: shown.cover }}
          style={[
            styles.artwork,
            {
              width: artSize,
              height: artSize,
              opacity: artAnim,
              transform: [
                {
                  scale: artAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.85, 1],
                  }),
                },
                {
                  // slide depuis la droite au changement de morceau + suivi du doigt
                  translateX: Animated.add(
                    artAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [90, 0],
                    }),
                    dragX
                  ),
                },
              ],
            },
          ]}
        />
      </View>

      <View style={styles.lower}>
      <View style={styles.meta}>
        <Image source={{ uri: shown.cover }} style={styles.metaCover} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>
            {shown.title}
          </Text>
          <Text style={styles.artist} numberOfLines={1}>
            {shown.artist}
          </Text>
        </View>
        <TouchableOpacity onPress={() => toggleLike(track.id)}>
          <Icon
            name={isLiked ? "heart" : "heart-outline"}
            size={28}
            color={isLiked ? "#1ed760" : "#fff"}
          />
        </TouchableOpacity>
        <TouchableOpacity onPress={openMenu} style={{ marginLeft: 14 }}>
          <Icon name="ellipsis-horizontal" size={26} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={styles.progressWrap}>
        <ProgressBar
          value={position}
          maximum={duration > 0 && isFinite(duration) ? duration : 0}
          onSeek={(v) => seekTo(v)}
        />
        <View style={styles.times}>
          <Text style={styles.time}>{format(position)}</Text>
          <Text style={styles.time}>{format(duration)}</Text>
        </View>
      </View>

      <View style={styles.controls}>
        <Pressable onPress={toggleShuffle}>
          <Icon
            name="shuffle"
            size={26}
            color={shuffle ? "#1ed760" : "#b3b3b3"}
          />
        </Pressable>
        <Pressable onPress={() => previous(true)}>
          <Icon name="play-skip-back" size={36} color="#fff" />
        </Pressable>
        <Pressable style={styles.playBtn} onPress={togglePlay}>
          <Icon
            name={isPlaying ? "pause" : "play"}
            size={40}
            color="#000"
          />
        </Pressable>
        <Pressable onPress={() => next(true)}>
          <Icon name="play-skip-forward" size={36} color="#fff" />
        </Pressable>
        <Pressable onPress={cycleRepeat}>
          <View>
            <Icon
              name="repeat"
              size={26}
              color={repeat !== "off" ? "#1ed760" : "#b3b3b3"}
            />
            {repeat === "one" && (
              <Text style={styles.repeatOne}>1</Text>
            )}
          </View>
        </Pressable>
      </View>

      <View style={styles.source}>
        <Icon
          name={isLocal ? "musical-notes" : "logo-youtube"}
          size={14}
          color="#b3b3b3"
        />
        <Text style={styles.sourceText}>
          {isLocal
            ? "Lecture depuis le téléchargement local"
            : "Lecture en streaming via YouTube"}
        </Text>
      </View>

      <View style={styles.bottomIcons}>
        <TouchableOpacity
          onPress={async () => {
            // Partage du morceau en cours (lien YouTube) — bouton réellement actif
            const url = `https://www.youtube.com/watch?v=${shown.youtubeId || ""}`;
            const text = `${shown.title} — ${shown.artist}\n${url}`;
            try {
              if (typeof navigator !== "undefined" && navigator.share) {
                await navigator.share({ title: shown.title, text });
              } else {
                await Share.share({ message: text, url });
              }
            } catch (e) { /* annulé ou non supporté : on ignore */ }
          }}
        >
          <Icon name="share-outline" size={22} color="#b3b3b3" />
        </TouchableOpacity>
      </View>
      </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#121212" },
  empty: {
    flex: 1,
    backgroundColor: "#121212",
    alignItems: "center",
    justifyContent: "center",
  },
  background: {
    ...StyleSheet.absoluteFillObject,
    width,
    height: "100%",
    resizeMode: "cover",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingTop: 48,
    paddingBottom: 8,
  },
  headerBtn: { padding: 6 },
  headerTitle: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
  },
  artworkWrap: {
    alignItems: "center",
    marginTop: 24,
    marginBottom: 28,
  },
  lower: { width: "100%", maxWidth: 560, alignSelf: "center" },
  artwork: {
    borderRadius: 8,
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
  },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  metaCover: {
    width: 76,
    height: 76,
    borderRadius: 8,
    marginRight: 14,
    backgroundColor: "#282828",
  },
  title: { color: "#fff", fontSize: 19, fontWeight: "700" },
  artist: { color: "#d9d9d9", fontSize: 15, marginTop: 4 },
  progressWrap: { paddingHorizontal: 24, marginTop: 24 },
  times: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: -4,
  },
  time: { color: "#d9d9d9", fontSize: 12 },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingHorizontal: 24,
    marginTop: 16,
  },
  playBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  repeatOne: {
    position: "absolute",
    top: -4,
    right: -2,
    color: "#1ed760",
    fontSize: 11,
    fontWeight: "700",
  },
  source: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
    gap: 6,
  },
  sourceText: { color: "#b3b3b3", fontSize: 12 },
  bottomIcons: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 28,
    marginTop: 18,
  },
});
