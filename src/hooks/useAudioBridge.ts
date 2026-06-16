import { useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { usePlayerStore, type Track, type Playlist, type ExternalFile } from "../stores/playerStore";

interface PositionEvent { position_secs: number }
interface StateEvent { is_playing: boolean; track_id: string | null; duration_secs: number }

const VIDEO_EXTS = new Set(["mp4", "mkv", "avi", "mov", "webm", "m4v", "wmv"]);

export async function openExternalFile(path: string) {
  interface FileMetaDto {
    title: string;
    artist?: string;
    album?: string;
    duration_secs: number;
    artwork_data?: string;
    is_video: boolean;
    is_supported: boolean;
  }

  let meta: FileMetaDto;
  try {
    meta = await invoke<FileMetaDto>("get_file_metadata", { path });
    if (!meta.is_supported) return;
  } catch (e) {
    console.error("get_file_metadata failed:", e);
    return;
  }

  const ef: ExternalFile = {
    path,
    title: meta.title,
    artist: meta.artist,
    album: meta.album,
    durationSecs: meta.duration_secs,
    artworkData: meta.artwork_data,
    isVideo: meta.is_video || VIDEO_EXTS.has(path.split(".").pop()?.toLowerCase() ?? ""),
  };

  // Always stop Rust audio engine first (prevents double-playback with video)
  await invoke("stop_playback").catch(() => {});

  // Single atomic state update (no intermediate re-renders)
  usePlayerStore.getState().openExternalPlay(ef);

  // Start audio engine for non-video files
  if (!ef.isVideo) {
    await invoke("play_track", {
      path: ef.path,
      trackId: "external",
      durationSecs: ef.durationSecs,
    }).catch(console.error);
  }
}

export async function invokePlay(track: Track) {
  await invoke("play_track", {
    path: track.path,
    trackId: track.id,
    durationSecs: track.durationSecs,
  });
}

export function useAudioBridge() {
  const {
    setPosition,
    setIsPlaying,
    volume,
    advanceQueue,
    updateTrackArtwork,
    currentTrack,
    externalFile,
    isPlaying,
    showDiscordActivity,
  } = usePlayerStore();

  const volumeRef = useRef(volume);
  volumeRef.current = volume;

  useEffect(() => {
    invoke("set_volume", { volume }).catch(() => {});
  }, [volume]);

  useEffect(() => {
    const unsubs: UnlistenFn[] = [];

    (async () => {
      unsubs.push(
        await listen<PositionEvent>("player:position", (e) => {
          setPosition(e.payload.position_secs);
        }),
        await listen<StateEvent>("player:state", (e) => {
          setIsPlaying(e.payload.is_playing);
        }),
        await listen<void>("player:ended", async () => {
          const next = advanceQueue();
          if (next) {
            await invokePlay(next);
          } else {
            setIsPlaying(false);
          }
        }),
        await listen<void>("player:crossfade_start", async () => {
          const next = usePlayerStore.getState().advanceQueue();
          if (next) {
            await invoke("crossfade_load", {
              path: next.path,
              trackId: next.id,
              durationSecs: next.durationSecs,
            }).catch(() => {});
          }
        }),
        await listen<number>("library:changed", () => {
          loadLibrary();
        }),

        // Explorer double-click / Open With / single-instance forwarding
        await listen<string>("file:opened", (e) => {
          if (e.payload) openExternalFile(e.payload).catch(console.error);
        }),
      );

      // Drag & drop (Tauri v2 API)
      unsubs.push(
        await getCurrentWindow().onDragDropEvent((e) => {
          if (e.payload.type === "drop" && e.payload.paths.length > 0) {
            openExternalFile(e.payload.paths[0]).catch(console.error);
          }
        }),
      );
    })();

    return () => unsubs.forEach((u) => u());
  }, [setPosition, setIsPlaying, advanceQueue]);

  useEffect(() => {
    if (!currentTrack) return;
    if (currentTrack.artworkData) return;
    if (!currentTrack.artworkPath) return;

    invoke<string>("get_artwork_base64", { path: currentTrack.artworkPath })
      .then((data) => updateTrackArtwork(currentTrack.id, data))
      .catch(() => {});
  }, [currentTrack?.id]);

  // Discord Rich Presence — 再生中の曲を表示
  useEffect(() => {
    if (!showDiscordActivity) {
      invoke("clear_discord_presence").catch(() => {});
      return;
    }
    const title = currentTrack?.title ?? externalFile?.title;
    const artist = currentTrack?.artist ?? externalFile?.artist;
    if (!title) {
      invoke("clear_discord_presence").catch(() => {});
      return;
    }
    invoke("update_discord_presence", { title, artist, isPlaying }).catch(() => {});
  }, [currentTrack?.id, currentTrack?.title, currentTrack?.artist, externalFile?.path, isPlaying, showDiscordActivity]);
}

export async function loadLibrary() {
  try {
    const raw = await invoke<Array<{
      id: string; path: string; title: string;
      artist?: string; album?: string; album_artist?: string;
      track_number?: number; year?: number; duration_secs: number;
      artwork_path?: string; date_added: string; play_count: number;
      liked: boolean;
    }>>("get_tracks");

    const tracks: Track[] = raw.map((r) => ({
      id: r.id,
      path: r.path,
      title: r.title,
      artist: r.artist,
      album: r.album,
      albumArtist: r.album_artist,
      trackNumber: r.track_number,
      year: r.year,
      durationSecs: r.duration_secs,
      artworkPath: r.artwork_path,
      dateAdded: r.date_added,
      playCount: r.play_count,
      liked: r.liked ?? false,
    }));

    usePlayerStore.getState().setTracks(tracks);
  } catch (e) {
    console.error("loadLibrary error:", e);
  }
}

export async function loadPlaylists() {
  try {
    const raw = await invoke<Array<{
      id: string; name: string; created_at: string; track_count: number;
      description?: string; image_data?: string;
    }>>("get_playlists");

    const playlists: Playlist[] = raw.map((r) => ({
      id: r.id,
      name: r.name,
      createdAt: r.created_at,
      trackCount: r.track_count,
      description: r.description,
      imageData: r.image_data,
    }));

    usePlayerStore.getState().setPlaylists(playlists);
  } catch (e) {
    console.error("loadPlaylists error:", e);
  }
}

export async function loadArtwork(artworkPath: string, trackId: string) {
  try {
    const data = await invoke<string>("get_artwork_base64", { path: artworkPath });
    usePlayerStore.getState().updateTrackArtwork(trackId, data);
    return data;
  } catch {
    return null;
  }
}

export async function toggleLike(trackId: string) {
  try {
    const liked = await invoke<boolean>("toggle_like", { trackId });
    usePlayerStore.getState().updateTrackLiked(trackId, liked);
    return liked;
  } catch (e) {
    console.error("toggleLike error:", e);
    return null;
  }
}
