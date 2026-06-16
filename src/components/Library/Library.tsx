import { useRef, useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { invoke } from "@tauri-apps/api/core";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  RiSearchLine, RiMusicFill, RiPlayFill,
  RiHeartFill, RiHeartLine, RiMoreLine, RiPlayListAddFill,
} from "react-icons/ri";
import { usePlayerStore, type Track } from "../../stores/playerStore";
import { invokePlay, loadPlaylists, toggleLike, loadArtwork } from "../../hooks/useAudioBridge";
import { addToast } from "../Toast/Toast";
import { WaveIcon } from "../WaveIcon/WaveIcon";
import sleepImg from "../../assets/chara/sleep.png";
import styles from "./Library.module.css";

function formatTime(secs: number) {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

interface MenuState {
  trackId: string;
  top: number;
  right: number;
}

export function Library() {
  const [query, setQuery] = useState("");
  const [menuState, setMenuState] = useState<MenuState | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const { setQueue, currentTrack, isPlaying, setIsPlaying, playlists } = usePlayerStore();
  const tracks = usePlayerStore((s) => s.tracks);

  const filtered = tracks.filter(
    (t) =>
      t.title.toLowerCase().includes(query.toLowerCase()) ||
      (t.artist ?? "").toLowerCase().includes(query.toLowerCase()) ||
      (t.album ?? "").toLowerCase().includes(query.toLowerCase())
  );

  const rowVirtualizer = useVirtualizer({
    count: filtered.length,
    getScrollElement: () => listRef.current,
    estimateSize: () => 56,
    overscan: 8,
  });

  const handlePlay = async (track: Track, index: number) => {
    if (currentTrack?.id === track.id) {
      if (isPlaying) {
        await invoke("pause_playback");
        setIsPlaying(false);
      } else {
        await invoke("resume_playback");
        setIsPlaying(true);
      }
    } else {
      const ids = filtered.map((t) => t.id);
      setQueue(ids, index);
      await invokePlay(track);
    }
  };

  const handleMenuOpen = useCallback((e: React.MouseEvent, trackId: string) => {
    e.stopPropagation();
    if (menuState?.trackId === trackId) { setMenuState(null); return; }
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setMenuState({ trackId, top: rect.bottom + 4, right: window.innerWidth - rect.right });
  }, [menuState]);

  const handleAddToPlaylist = useCallback(async (trackId: string, playlistId: string) => {
    try {
      await invoke("add_track_to_playlist", { playlistId, trackId });
      const pl = playlists.find((p) => p.id === playlistId);
      addToast({ message: `「${pl?.name}」に追加しました ♪`, type: "success" });
      await loadPlaylists();
    } catch (e) {
      addToast({ message: `エラー: ${e}`, type: "error" });
    }
    setMenuState(null);
  }, [playlists]);

  const handleToggleLike = useCallback(async (trackId: string) => {
    const result = await toggleLike(trackId);
    if (result === null) addToast({ message: "エラーが発生しました", type: "error" });
  }, []);

  useEffect(() => {
    if (!menuState) return;
    const handler = () => setMenuState(null);
    window.addEventListener("click", handler, { once: true });
    return () => window.removeEventListener("click", handler);
  }, [menuState]);

  return (
    <div className={styles.library}>
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <div className={styles.titleLeft}>
            <h1 className={styles.title}>ライブラリ</h1>
            <img src={sleepImg} alt="chara" className={styles.charaAccent} />
          </div>
          <div className={styles.searchWrap}>
            <RiSearchLine className={styles.searchIcon} />
            <motion.input
              type="text"
              placeholder="検索..."
              className={styles.search}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              whileFocus={{ scale: 1.01 }}
              transition={{ duration: 0.15 }}
            />
          </div>
        </div>
        {tracks.length > 0 && (
          <p className={styles.meta}>{tracks.length}曲{query ? ` · ${filtered.length}件ヒット` : ""}</p>
        )}
      </div>

      <div ref={listRef} className={styles.list}>
        {tracks.length === 0 ? (
          <motion.div className={styles.empty} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <RiMusicFill className={styles.emptyIcon} />
            <p>設定からフォルダを追加して音楽を読み込んでね ♪</p>
          </motion.div>
        ) : filtered.length === 0 ? (
          <motion.div className={styles.empty} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <RiMusicFill className={styles.emptyIcon} />
            <p>見つかりませんでした</p>
          </motion.div>
        ) : (
          <div style={{ height: `${rowVirtualizer.getTotalSize()}px`, position: "relative" }}>
            {rowVirtualizer.getVirtualItems().map((vRow) => {
              const track = filtered[vRow.index];
              return (
                <TrackRow
                  key={vRow.key}
                  track={track}
                  index={vRow.index}
                  isActive={currentTrack?.id === track.id}
                  isPlaying={isPlaying && currentTrack?.id === track.id}
                  onPlay={() => handlePlay(track, vRow.index)}
                  menuOpen={menuState?.trackId === track.id}
                  onMenuOpen={(e) => handleMenuOpen(e, track.id)}
                  onToggleLike={() => handleToggleLike(track.id)}
                  style={{
                    position: "absolute",
                    top: 0, left: 0, width: "100%",
                    transform: `translateY(${vRow.start}px)`,
                  }}
                />
              );
            })}
          </div>
        )}
      </div>

      <AnimatePresence>
        {menuState && (
          <FixedMenu
            top={menuState.top}
            right={menuState.right}
            playlists={playlists}
            onAddToPlaylist={(plId) => handleAddToPlaylist(menuState.trackId, plId)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function FixedMenu({ top, right, playlists, onAddToPlaylist }: {
  top: number; right: number;
  playlists: Array<{ id: string; name: string }>;
  onAddToPlaylist: (plId: string) => void;
}) {
  return (
    <motion.div
      className={styles.menuFixed}
      style={{ top, right }}
      initial={{ opacity: 0, scale: 0.9, y: -4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9, y: -4 }}
      transition={{ duration: 0.12 }}
      onClick={(e) => e.stopPropagation()}
    >
      <p className={styles.menuHeader}><RiPlayListAddFill /> プレイリストに追加</p>
      {playlists.length === 0 ? (
        <p className={styles.menuEmpty}>プレイリストなし</p>
      ) : (
        playlists.map((pl) => (
          <button key={pl.id} className={styles.menuItem} onClick={() => onAddToPlaylist(pl.id)}>
            {pl.name}
          </button>
        ))
      )}
    </motion.div>
  );
}

interface TrackRowProps {
  track: Track;
  index: number;
  isActive: boolean;
  isPlaying: boolean;
  onPlay: () => void;
  menuOpen: boolean;
  onMenuOpen: (e: React.MouseEvent) => void;
  onToggleLike: () => void;
  style?: React.CSSProperties;
}

function TrackRow({ track, index, isActive, isPlaying, onPlay, menuOpen, onMenuOpen, onToggleLike, style }: TrackRowProps) {
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (track.artworkData || !track.artworkPath) return;
    const t = setTimeout(() => loadArtwork(track.artworkPath!, track.id), 80);
    return () => clearTimeout(t);
  }, [track.id]);

  return (
    <div
      className={`${styles.row} ${isActive ? styles.rowActive : ""} ${hovered ? styles.rowHovered : ""}`}
      style={style}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onDoubleClick={onPlay}
    >
      {/* num / play / wave */}
      <div className={styles.rowNum}>
        <AnimatePresence mode="wait">
          {isPlaying ? (
            <motion.div key="wave" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <WaveIcon />
            </motion.div>
          ) : hovered || isActive ? (
            <motion.button key="play" className={styles.playBtn} onClick={onPlay}
              initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
              transition={{ duration: 0.12 }} whileTap={{ scale: 0.8 }}
            >
              <RiPlayFill />
            </motion.button>
          ) : (
            <motion.span key="num" className={styles.numText}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            >
              {index + 1}
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {/* artwork */}
      <div className={styles.rowArtwork}>
        {track.artworkData ? (
          <img src={track.artworkData} alt="" className={styles.artworkImg} />
        ) : (
          <div className={styles.artworkFallback} />
        )}
      </div>

      {/* meta: title + artist */}
      <div className={styles.rowMeta}>
        <p className={`${styles.trackTitle} ${isActive ? styles.trackTitleActive : ""}`}>
          {track.title}
        </p>
        <p className={styles.trackArtist}>{track.artist ?? "Unknown"}</p>
      </div>

      {/* album */}
      <span className={styles.colAlbum}>{track.album ?? "—"}</span>

      {/* dur + like + more */}
      <div className={styles.rowRight}>
        <span className={styles.durText}>{formatTime(track.durationSecs)}</span>
        <button
          className={`${styles.heartBtn} ${track.liked ? styles.heartBtnActive : ""} ${hovered || track.liked ? styles.heartBtnVisible : ""}`}
          onClick={(e) => { e.stopPropagation(); onToggleLike(); }}
        >
          {track.liked ? <RiHeartFill /> : <RiHeartLine />}
        </button>
        <button
          className={`${styles.moreBtn} ${hovered || menuOpen ? styles.moreBtnVisible : ""}`}
          onClick={onMenuOpen}
        >
          <RiMoreLine />
        </button>
      </div>
    </div>
  );
}

