import { useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import { usePlayerStore } from "../stores/playerStore";

export function useOSIntegration(
  handlePlayPause: () => void,
  handleNext: () => void,
  handlePrev: () => void,
) {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const prevTrackIdRef = useRef<string | null>(null);

  // Track change → SMTC metadata + desktop notification
  useEffect(() => {
    if (!currentTrack) return;
    if (currentTrack.id === prevTrackIdRef.current) return;
    prevTrackIdRef.current = currentTrack.id;

    invoke("smtc_set_metadata", {
      title: currentTrack.title,
      artist: currentTrack.artist ?? "",
      album: currentTrack.album ?? "",
      durationSecs: currentTrack.durationSecs,
      artworkPath: currentTrack.artworkPath ?? null,
    }).catch(() => {});

    // Desktop notification (fire-and-forget)
    (async () => {
      try {
        let granted = await isPermissionGranted();
        if (!granted) {
          const perm = await requestPermission();
          granted = perm === "granted";
        }
        if (granted) {
          const body = [currentTrack.artist, currentTrack.album]
            .filter(Boolean)
            .join(" · ");
          sendNotification({
            title: currentTrack.title,
            body: body || undefined,
          });
        }
      } catch {
        // Notifications not available — silently skip
      }
    })();
  }, [currentTrack?.id]);

  // Play state → SMTC playback state
  useEffect(() => {
    if (!currentTrack) return;
    invoke("smtc_set_playback", {
      isPlaying,
      positionSecs: usePlayerStore.getState().positionSecs,
    }).catch(() => {});
  }, [isPlaying, currentTrack?.id]);

  // Tray and SMTC media key events → player actions
  useEffect(() => {
    const unsubs: UnlistenFn[] = [];

    (async () => {
      unsubs.push(
        await listen("tray:play_pause", () => handlePlayPause()),
        await listen("tray:next",       () => handleNext()),
        await listen("tray:prev",       () => handlePrev()),
        await listen("smtc:play",       () => handlePlayPause()),
        await listen("smtc:pause",      () => handlePlayPause()),
        await listen("smtc:next",       () => handleNext()),
        await listen("smtc:prev",       () => handlePrev()),
      );
    })();

    return () => unsubs.forEach((u) => u());
  }, [handlePlayPause, handleNext, handlePrev]);
}
