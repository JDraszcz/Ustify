import React, { useEffect, useRef } from "react";
import { View } from "react-native";
import { usePlayer } from "../context/PlayerContext";

const STATE_NAMES = {
  "-1": "unstarted",
  0: "ended",
  1: "playing",
  2: "paused",
  3: "buffering",
  5: "cued",
};

export default function YouTubePlayer() {
  const { onYouTubeMessage } = usePlayer();
  const iframeRef = useRef(null);

  useEffect(() => {
    let ready = false;
    const queue = [];

    const doSend = (cmd, arg) => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      const func =
        cmd === "load"
          ? "loadVideoById"
          : cmd === "seek"
          ? "seekTo"
          : `${cmd}Video`;
      const args = cmd === "load" ? [arg] : cmd === "seek" ? [arg, true] : [];
      win.postMessage(JSON.stringify({ event: "command", func, args }), "*");
    };

    window.__ustifyYT = {
      send: (cmd, arg) => {
        if (ready) doSend(cmd, arg);
        else queue.push([cmd, arg]);
      },
    };

    const post = (state, currentTime, duration) => {
      onYouTubeMessage({
        nativeEvent: {
          data: JSON.stringify({ type: "state", state, currentTime, duration }),
        },
      });
    };

    const onMsg = (e) => {
      try {
        const d = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
        if (!d || d.id === undefined || !d.event) return;
        if (d.event === "listening") {
          if (!ready) {
            ready = true;
            while (queue.length) {
              const [cmd, arg] = queue.shift();
              doSend(cmd, arg);
            }
          }
          return;
        }
        if (d.event === "infoDelivery" && d.info) {
          post(
            STATE_NAMES[String(d.info.playerState)] || "unstarted",
            d.info.currentTime || 0,
            d.info.duration || 0
          );
        } else if (d.event === "onStateChange") {
          post(STATE_NAMES[String(d.data)] || "unstarted");
        }
      } catch (err) {}
    };

    window.addEventListener("message", onMsg);
    const ping = () => {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: "listening" }),
        "*"
      );
    };
    ping();
    const iv = setInterval(() => {
      if (!ready) ping();
    }, 500);

    return () => {
      clearInterval(iv);
      window.removeEventListener("message", onMsg);
      delete window.__ustifyYT;
    };
  }, [onYouTubeMessage]);

  const src = `https://www.youtube.com/embed/?enablejsapi=1&controls=0&disablekb=1&modestbranding=1&playsinline=1&rel=0&origin=${encodeURIComponent(
    window.location.origin
  )}`;

  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", bottom: 0, left: 0, opacity: 0.01 }}
    >
      <iframe
        ref={iframeRef}
        src={src}
        width="2"
        height="2"
        title="youtube-player"
        allow="autoplay; encrypted-media; fullscreen"
        style={{ border: 0 }}
      />
    </View>
  );
}
