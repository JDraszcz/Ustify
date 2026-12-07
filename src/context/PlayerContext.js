import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Platform } from "react-native";
import { Audio } from "expo-av";
import { TRACKS } from "../data/tracks";
import { recordPlay } from "../services/search";

const PlayerContext = createContext(null);

export const usePlayer = () => useContext(PlayerContext);

export function PlayerProvider({ children }) {
  const [queue, setQueue] = useState(TRACKS);
  const [index, setIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState("off"); // 'off' | 'all' | 'one'
  const [liked, setLiked] = useState({});

  const soundRef = useRef(null);
  const webViewRef = useRef(null);
  const track = index >= 0 ? queue[index] : null;
  const isLocal = !!(track && track.downloaded && track.localUri);

  const youtubeCommand = useCallback((cmd, arg) => {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined" && window.__ustifyYT) {
        window.__ustifyYT.send(cmd, arg);
      }
      return;
    }
    const js = `window.sendCommand && window.sendCommand(${JSON.stringify(
      cmd
    )}${arg !== undefined ? `, ${JSON.stringify(arg)}` : ""}); true;`;
    webViewRef.current?.injectJavaScript(js);
  }, []);

  const stopLocal = useCallback(async () => {
    if (soundRef.current) {
      try {
        await soundRef.current.unloadAsync();
      } catch (e) {}
      soundRef.current = null;
    }
  }, []);

  const playLocal = useCallback(
    async (t) => {
      await stopLocal();
      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
      });
      const { sound } = await Audio.Sound.createAsync(
        { uri: t.localUri },
        { shouldPlay: true },
        (status) => {
          if (!status.isLoaded) return;
          setPosition(status.positionMillis || 0);
          setDuration(status.durationMillis || t.duration * 1000);
          setIsPlaying(status.isPlaying);
          if (status.didJustFinish) {
            setIsPlaying(false);
          }
        }
      );
      soundRef.current = sound;
      setIsPlaying(true);
      setDuration(t.duration * 1000);
    },
    [stopLocal]
  );

  const playTrackAt = useCallback(
    (i, list) => {
      const q = list || queue;
      const t = q[i];
      if (!t) return;
      recordPlay(t);
      if (list && list !== queue) setQueue(list);
      setIndex(i);
      setPosition(0);
      setDuration(t.duration * 1000);
      if (t.downloaded && t.localUri) {
        youtubeCommand("pause");
        playLocal(t);
      } else if (t.youtubeId) {
        stopLocal();
        setIsPlaying(false);
        youtubeCommand("load", t.youtubeId);
        youtubeCommand("play");
        setIsPlaying(true);
      }
    },
    [queue, playLocal, stopLocal, youtubeCommand]
  );

  const togglePlay = useCallback(() => {
    if (!track) return;
    if (isLocal) {
      if (isPlaying) {
        soundRef.current?.pauseAsync();
        setIsPlaying(false);
      } else {
        soundRef.current?.playAsync();
        setIsPlaying(true);
      }
    } else {
      youtubeCommand(isPlaying ? "pause" : "play");
      setIsPlaying(!isPlaying);
    }
  }, [track, isLocal, isPlaying, youtubeCommand]);

  const seekTo = useCallback(
    (ms) => {
      setPosition(ms);
      if (isLocal) {
        soundRef.current?.setPositionAsync(ms);
      } else {
        youtubeCommand("seek", ms / 1000);
      }
    },
    [isLocal, youtubeCommand]
  );

  const next = useCallback(() => {
    if (!queue.length) return;
    let i;
    if (shuffle) {
      do {
        i = Math.floor(Math.random() * queue.length);
      } while (queue.length > 1 && i === index);
    } else {
      i = (index + 1) % queue.length;
    }
    playTrackAt(i);
  }, [queue, index, shuffle, playTrackAt]);

  const previous = useCallback(() => {
    if (position > 3000) {
      seekTo(0);
      return;
    }
    const i = (index - 1 + queue.length) % queue.length;
    playTrackAt(i);
  }, [position, index, queue.length, seekTo, playTrackAt]);

  const onEnded = useCallback(() => {
    if (repeat === "one") {
      seekTo(0);
      if (isLocal) soundRef.current?.playAsync();
      else youtubeCommand("play");
      setIsPlaying(true);
    } else {
      next();
    }
  }, [repeat, seekTo, isLocal, youtubeCommand, next]);

  const onYouTubeMessage = useCallback(
    (event) => {
      try {
        const data = JSON.parse(event.nativeEvent.data);
        if (data.type === "state") {
          if (typeof data.currentTime === "number")
            setPosition(data.currentTime * 1000);
          if (typeof data.duration === "number" && data.duration > 0)
            setDuration(data.duration * 1000);
          if (data.state === "playing") setIsPlaying(true);
          if (data.state === "paused") setIsPlaying(false);
          if (data.state === "ended") onEnded();
        }
      } catch (e) {}
    },
    [onEnded]
  );

  useEffect(() => {
    return () => {
      stopLocal();
    };
  }, [stopLocal]);

  const playYouTubeItem = useCallback(
    (item) => {
      playTrackAt(0, [item]);
    },
    [playTrackAt]
  );

  const value = {
    queue,
    index,
    track,
    playYouTubeItem,
    isPlaying,
    position,
    duration,
    shuffle,
    repeat,
    liked,
    isLocal,
    webViewRef,
    playTrackAt,
    playTracks: (list, i = 0) => playTrackAt(i, list),
    togglePlay,
    seekTo,
    next,
    previous,
    toggleShuffle: () => setShuffle((s) => !s),
    cycleRepeat: () =>
      setRepeat((r) => (r === "off" ? "all" : r === "all" ? "one" : "off")),
    toggleLike: (id) => setLiked((l) => ({ ...l, [id]: !l[id] })),
    onYouTubeMessage,
  };

  return (
    <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>
  );
}
