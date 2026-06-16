import { create } from "zustand";

export type RepeatMode = "none" | "one" | "all";
export type CharaState = "main" | "music" | "sleep" | "piece";
export type ActiveView = "library" | "albums" | "artists" | "queue" | "favorites" | "playlist" | "settings" | "nowplaying";
export type BuiltinTheme = "dark" | "light" | "system";
export type Theme = BuiltinTheme | string; // string = カスタムテーマ ID

export interface CustomTheme {
  id: string;
  name: string;
  author?: string;
  /** ベーステーマ（dark/light から継承） */
  base: "dark" | "light";
  colors: Record<string, string>;
}

export interface Track {
  id: string;
  path: string;
  title: string;
  artist?: string;
  album?: string;
  albumArtist?: string;
  trackNumber?: number;
  year?: number;
  durationSecs: number;
  artworkPath?: string;
  artworkData?: string;
  dateAdded: string;
  playCount: number;
  liked: boolean;
}

export interface ExternalFile {
  path: string;
  title: string;
  artist?: string;
  album?: string;
  durationSecs: number;    // 0 for video (resolved by <video> element)
  artworkData?: string;    // data URL
  isVideo: boolean;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  imageData?: string;
  trackCount: number;
  createdAt: string;
}

interface PlayerState {
  currentTrack: Track | null;
  isPlaying: boolean;
  positionSecs: number;
  volume: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  queue: string[];
  queueIndex: number;
  charaState: CharaState;
  tracks: Track[];
  playlists: Playlist[];
  activePlaylistId: string | null;
  activeView: ActiveView;
  prevView: ActiveView;
  isSleeping: boolean;
  theme: Theme;
  customThemes: CustomTheme[];
  showVisualizer: boolean;
  showDiscordActivity: boolean;
  externalFile: ExternalFile | null;
  isVideoMode: boolean;

  setCurrentTrack: (track: Track | null) => void;
  setIsPlaying: (v: boolean) => void;
  setPosition: (secs: number) => void;
  setVolume: (v: number) => void;
  setRepeatMode: (m: RepeatMode) => void;
  toggleShuffle: () => void;
  setCharaState: (s: CharaState) => void;
  setTracks: (tracks: Track[]) => void;
  setPlaylists: (playlists: Playlist[]) => void;
  setActivePlaylist: (id: string | null) => void;
  setActiveView: (v: ActiveView) => void;
  setIsSleeping: (v: boolean) => void;
  setTheme: (t: Theme) => void;
  setShowVisualizer: (v: boolean) => void;
  setShowDiscordActivity: (v: boolean) => void;
  addCustomTheme: (t: CustomTheme) => void;
  removeCustomTheme: (id: string) => void;
  setExternalFile: (f: ExternalFile | null) => void;
  setVideoMode: (v: boolean) => void;
  openNowPlaying: () => void;
  openExternalPlay: (file: ExternalFile) => void;

  setQueue: (ids: string[], startIndex: number) => void;
  advanceQueue: () => Track | null;
  retreatQueue: () => Track | null;
  updateTrackArtwork: (id: string, data: string) => void;
  updateTrackLiked: (id: string, liked: boolean) => void;
}

const savedTheme: Theme = (typeof localStorage !== "undefined"
  ? localStorage.getItem("kawaii-theme")
  : null) ?? "dark";

const savedCustomThemes: CustomTheme[] = (() => {
  try {
    return JSON.parse(localStorage.getItem("kawaii-custom-themes") ?? "[]");
  } catch { return []; }
})();

export const usePlayerStore = create<PlayerState>((set, get) => ({
  currentTrack: null,
  isPlaying: false,
  positionSecs: 0,
  volume: 0.8,
  repeatMode: "none",
  shuffle: false,
  queue: [],
  queueIndex: 0,
  charaState: "main",
  tracks: [],
  playlists: [],
  activePlaylistId: null,
  activeView: "library",
  prevView: "library",
  isSleeping: false,
  theme: savedTheme,
  customThemes: savedCustomThemes,
  showVisualizer: localStorage.getItem("kawaii-visualizer") !== "0",
  showDiscordActivity: localStorage.getItem("kawaii-discord-activity") !== "0",
  externalFile: null,
  isVideoMode: false,

  setCurrentTrack: (track) =>
    set({
      currentTrack: track,
      charaState: track ? "music" : "main",
      positionSecs: 0,
      // Clear external file state when a library track is explicitly set
      ...(track ? { externalFile: null, isVideoMode: false } : {}),
    }),
  setIsPlaying: (v) =>
    set((s) => ({ isPlaying: v, charaState: v ? "music" : s.currentTrack ? "main" : "main" })),
  setPosition: (secs) => set({ positionSecs: secs }),
  setVolume: (v) => set({ volume: v }),
  setRepeatMode: (m) => set({ repeatMode: m }),
  toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),
  setCharaState: (s) => set({ charaState: s }),
  setTracks: (tracks) => set({ tracks }),
  setPlaylists: (playlists) => set({ playlists }),
  setActivePlaylist: (id) => set({ activePlaylistId: id }),
  setActiveView: (v) => set((s) => ({ activeView: v, prevView: s.activeView !== "nowplaying" ? s.activeView : s.prevView })),
  setExternalFile: (f) => set({ externalFile: f }),
  setVideoMode: (v) => set({ isVideoMode: v }),
  openNowPlaying: () => set((s) => ({
    activeView: "nowplaying",
    prevView: s.activeView !== "nowplaying" ? s.activeView : s.prevView,
  })),

  openExternalPlay: (file) => set((s) => ({
    externalFile: file,
    isVideoMode: file.isVideo,
    currentTrack: null,
    isPlaying: !file.isVideo, // video element controls its own playback
    positionSecs: 0,
    charaState: "music",
    activeView: "nowplaying",
    prevView: s.activeView !== "nowplaying" ? s.activeView : s.prevView,
  })),
  setIsSleeping: (v) => set({ isSleeping: v }),
  setTheme: (t) => {
    localStorage.setItem("kawaii-theme", t);
    set({ theme: t });
  },
  setShowVisualizer: (v) => {
    localStorage.setItem("kawaii-visualizer", v ? "1" : "0");
    set({ showVisualizer: v });
  },
  setShowDiscordActivity: (v) => {
    localStorage.setItem("kawaii-discord-activity", v ? "1" : "0");
    set({ showDiscordActivity: v });
  },
  addCustomTheme: (t) =>
    set((s) => {
      const next = [...s.customThemes, t];
      localStorage.setItem("kawaii-custom-themes", JSON.stringify(next));
      return { customThemes: next };
    }),
  removeCustomTheme: (id) =>
    set((s) => {
      const next = s.customThemes.filter((t) => t.id !== id);
      localStorage.setItem("kawaii-custom-themes", JSON.stringify(next));
      // 削除したテーマが現在選択中なら dark に戻す
      const theme = s.theme === id ? "dark" : s.theme;
      if (theme !== s.theme) localStorage.setItem("kawaii-theme", theme);
      return { customThemes: next, theme };
    }),

  setQueue: (ids, startIndex) => {
    const { tracks } = get();
    const track = tracks.find((t) => t.id === ids[startIndex]) ?? null;
    set({
      queue: ids,
      queueIndex: startIndex,
      currentTrack: track,
      positionSecs: 0,
      externalFile: null,
      isVideoMode: false,
    });
  },

  advanceQueue: () => {
    const { queue, queueIndex, tracks, repeatMode, shuffle } = get();
    if (queue.length === 0) return null;
    if (repeatMode === "one") return tracks.find((t) => t.id === queue[queueIndex]) ?? null;
    let nextIdx: number;
    if (shuffle) {
      nextIdx = Math.floor(Math.random() * queue.length);
    } else {
      nextIdx = queueIndex + 1;
      if (nextIdx >= queue.length) {
        if (repeatMode === "all") nextIdx = 0;
        else return null;
      }
    }
    const track = tracks.find((t) => t.id === queue[nextIdx]) ?? null;
    if (track) set({ queueIndex: nextIdx, currentTrack: track, positionSecs: 0, externalFile: null, isVideoMode: false });
    return track;
  },

  retreatQueue: () => {
    const { queue, queueIndex, positionSecs, tracks } = get();
    if (positionSecs > 3 || queueIndex === 0) {
      return tracks.find((t) => t.id === queue[queueIndex]) ?? null;
    }
    const prevIdx = queueIndex - 1;
    const track = tracks.find((t) => t.id === queue[prevIdx]) ?? null;
    if (track) set({ queueIndex: prevIdx, currentTrack: track, positionSecs: 0, externalFile: null, isVideoMode: false });
    return track;
  },

  updateTrackArtwork: (id, data) =>
    set((s) => ({
      tracks: s.tracks.map((t) => (t.id === id ? { ...t, artworkData: data } : t)),
      currentTrack: s.currentTrack?.id === id
        ? { ...s.currentTrack, artworkData: data } : s.currentTrack,
    })),

  updateTrackLiked: (id, liked) =>
    set((s) => ({
      tracks: s.tracks.map((t) => (t.id === id ? { ...t, liked } : t)),
      currentTrack: s.currentTrack?.id === id
        ? { ...s.currentTrack, liked } : s.currentTrack,
    })),
}));
