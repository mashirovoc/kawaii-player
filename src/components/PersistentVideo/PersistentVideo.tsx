import { useEffect, useRef, useCallback } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { usePlayerStore } from "../../stores/playerStore";
import { videoRef } from "../../videoRef";

/**
 * A single persistent <video> element that lives for the lifetime of the app
 * whenever an external video file is loaded. Stays mounted (and keeps playing)
 * even when the user navigates away from the VideoPlayer page.
 *
 * The VideoPlayer component renders only the controls overlay on top of this element.
 */
export function PersistentVideo() {
  const {
    isVideoMode, externalFile, isPlaying,
    activeView,
    setIsPlaying, setPosition, setExternalFile,
  } = usePlayerStore();

  const vidEl = useRef<HTMLVideoElement>(null);
  const isNowPlaying = activeView === "nowplaying";

  // Video event listeners (position, ended, duration)
  const onTime = useCallback(() => {
    if (vidEl.current) setPosition(vidEl.current.currentTime);
  }, [setPosition]);

  const onEnded = useCallback(() => setIsPlaying(false), [setIsPlaying]);

  const onMeta = useCallback(() => {
    const el = vidEl.current;
    if (!el || !isFinite(el.duration)) return; // some mp4/webm report Infinity until durationchange fires
    const current = usePlayerStore.getState().externalFile;
    if (current) setExternalFile({ ...current, durationSecs: el.duration });
  }, [setExternalFile]);

  // Keep videoRef in sync AND attach/detach DOM listeners exactly when the
  // <video> node mounts/unmounts. A useEffect with a dependency array won't
  // re-run at the right time here since the element is conditionally
  // rendered (mounted/unmounted as isVideoMode toggles) — a callback ref
  // fires precisely on every mount/unmount, which is what we need.
  const setVidRef = useCallback((el: HTMLVideoElement | null) => {
    const prev = vidEl.current;
    if (prev) {
      prev.removeEventListener("timeupdate", onTime);
      prev.removeEventListener("ended", onEnded);
      prev.removeEventListener("loadedmetadata", onMeta);
      prev.removeEventListener("durationchange", onMeta);
    }
    vidEl.current = el;
    videoRef.current = el;
    if (el) {
      el.addEventListener("timeupdate", onTime);
      el.addEventListener("ended", onEnded);
      el.addEventListener("loadedmetadata", onMeta);
      el.addEventListener("durationchange", onMeta);
    }
  }, [onTime, onEnded, onMeta]);

  // Sync play/pause state from store → video element
  useEffect(() => {
    const el = vidEl.current;
    if (!el || !isVideoMode) return;
    if (isPlaying && el.paused) el.play().catch(() => {});
    else if (!isPlaying && !el.paused) el.pause();
  }, [isPlaying, isVideoMode]);

  if (!isVideoMode || !externalFile) return null;

  return (
    <video
      ref={setVidRef}
      src={convertFileSrc(externalFile.path)}
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100%",
        objectFit: "contain",
        background: "#000",
        // Visible and on top only when on VideoPlayer page
        zIndex: isNowPlaying ? 15 : -1,
        opacity: isNowPlaying ? 1 : 0,
        pointerEvents: "none",
      }}
      autoPlay
      playsInline
      onPlay={() => usePlayerStore.getState().setIsPlaying(true)}
      onPause={() => usePlayerStore.getState().setIsPlaying(false)}
    />
  );
}
