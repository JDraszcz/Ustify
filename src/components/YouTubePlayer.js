import React, { useMemo } from "react";
import { View, StyleSheet } from "react-native";
import { WebView } from "react-native-webview";
import { usePlayer } from "../context/PlayerContext";

const html = `
<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
<style>html,body{margin:0;padding:0;background:#000;overflow:hidden}</style>
</head>
<body>
<div id="player"></div>
<script>
var tag = document.createElement('script');
tag.src = "https://www.youtube.com/iframe_api";
tag.onload = function () {
  window.player = new YT.Player('player', {
    height: '2',
    width: '2',
    videoId: '',
    playerVars: {
      autoplay: 0,
      controls: 0,
      disablekb: 1,
      modestbranding: 1,
      playsinline: 1,
      rel: 0
    },
    events: {
      onReady: function (e) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ready' }));
        var q = window.__cmdQueue || [];
        window.__cmdQueue = [];
        q.forEach(function (c) { window.sendCommand(c[0], c[1]); });
      },
      onStateChange: function (e) {
        var names = { '-1': 'unstarted', 0: 'ended', 1: 'playing', 2: 'paused', 3: 'buffering', 5: 'cued' };
        try {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'state',
            state: names[e.data] || String(e.data),
            currentTime: e.target.getCurrentTime ? e.target.getCurrentTime() : 0,
            duration: e.target.getDuration ? e.target.getDuration() : 0
          }));
        } catch (err) {}
      }
    }
  });
};
window.__cmdQueue = [];
window.sendCommand = function (cmd, arg) {
  if (!window.player || !window.player.playVideo) {
    window.__cmdQueue.push([cmd, arg]);
    return;
  }
  if (cmd === 'play') window.player.playVideo();
  else if (cmd === 'pause') window.player.pauseVideo();
  else if (cmd === 'seek') window.player.seekTo(arg, true);
  else if (cmd === 'load') { window.player.loadVideoById(arg); }
};
</script>
</body>
</html>
`;

export default function YouTubePlayer() {
  const { webViewRef, onYouTubeMessage } = usePlayer();
  const source = useMemo(() => ({ html }), []);

  return (
    <View style={styles.hidden} pointerEvents="none">
      <WebView
        ref={webViewRef}
        source={source}
        onMessage={onYouTubeMessage}
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        style={styles.webview}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: {
    position: "absolute",
    bottom: 0,
    left: 0,
    width: 2,
    height: 2,
    opacity: 0.01,
  },
  webview: { width: 2, height: 2, backgroundColor: "transparent" },
});
