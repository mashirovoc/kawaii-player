import { useRef, useCallback } from "react";
import { motion } from "framer-motion";
import { invoke } from "@tauri-apps/api/core";
import { useVirtualizer } from "@tanstack/react-virtual";
import { RiHeartFill, RiPlayFill } from "react-icons/ri";
import { usePlayerStore, type Track } from "../../stores/playerStore";
import { invokePlay, toggleLike } from "../../hooks/useAudioBridge";
import { addToast } from "../Toast/Toast";
import styles from "./Favorites.module.css";

function formatTime(secs: number) {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function Favorites() {
  const listRef = useRef<HTMLDivElement>(null);
  const { setQueue, currentTrack, isPlaying, setIsPlaying } = usePlayerStore();
  const tracks = usePlayerStore((s) => s.tracks);
  const liked = tracks.filter((t) => t.liked);

  const rowVirtualizer = useVirtualizer({
    count: liked.length,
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
      const ids = liked.map((t) => t.id);
      setQueue(ids, index);
      await invokePlay(track);
    }
  };

  const handleUnlike = useCallback(async (trackId: string, title: string) => {
    const result = await toggleLike(trackId);
    if (result === false) {
      addToast({ message: `「${title}」のいいねを解除しました`, type: "success" });
    }
  }, []);

  if (liked.length === 0) {
    return (
      <div className={styles.container}>
        <div className={styles.header}>
          <div className={styles.titleRow}>
            <motion.span className={styles.titleIcon}
              animate={{ scale: [1, 1.2, 1] }}
              transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
            >
              <RiHeartFill />
            </motion.span>
            <h1 className={styles.title}>お気に入り</h1>
          </div>
        </div>
        <div className={styles.empty}>
          <motion.div
            className={styles.emptyHeart}
            animate={{ scale: [1, 1.15, 1] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
          >
            <RiHeartFill />
          </motion.div>
          <p>ライブラリで ♥ を押してお気に入りを追加してね</p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <motion.span className={styles.titleIcon}
            animate={{ scale: [1, 1.1, 1] }}
            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
          >
            <RiHeartFill />
          </motion.span>
          <h1 className={styles.title}>お気に入り</h1>
        </div>
        <p className={styles.meta}>{liked.length}曲</p>
      </div>

      <div ref={listRef} className={styles.list}>
        <div style={{ height: `${rowVirtualizer.getTotalSize()}px`, position: "relative" }}>
          {rowVirtualizer.getVirtualItems().map((vRow) => {
            const track = liked[vRow.index];
            return (
              <FavRow
                key={track.id}
                track={track}
                position={vRow.index + 1}
                isActive={currentTrack?.id === track.id}
                isPlaying={isPlaying && currentTrack?.id === track.id}
                onPlay={() => handlePlay(track, vRow.index)}
                onUnlike={() => handleUnlike(track.id, track.title)}
                style={{
                  position: "absolute",
                  top: 0, left: 0, width: "100%",
                  transform: `translateY(${vRow.start}px)`,
                }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface FavRowProps {
  track: Track;
  position: number;
  isActive: boolean;
  isPlaying: boolean;
  onPlay: () => void;
  onUnlike: () => void;
  style?: React.CSSProperties;
}

function FavRow({ track, position, isActive, isPlaying, onPlay, onUnlike, style }: FavRowProps) {
  return (
    <motion.div
      className={`${styles.row} ${isActive ? styles.rowCurrent : ""}`}
      style={style}
      onDoubleClick={onPlay}
      whileHover={{ backgroundColor: "var(--bg-card-hover)" }}
    >
      <div className={styles.rowNum}>
        {isActive ? (
          isPlaying ? <WaveIcon /> : (
            <motion.button className={styles.playBtn} onClick={onPlay} whileTap={{ scale: 0.85 }}>
              <RiPlayFill />
            </motion.button>
          )
        ) : (
          <span className={styles.numText}>{position}</span>
        )}
      </div>

      <div className={styles.rowArtwork}>
        {track.artworkData ? (
          <img src={track.artworkData} alt="" className={styles.artwork} />
        ) : (
          <div className={styles.artworkFallback} />
        )}
      </div>

      <div className={styles.rowMeta}>
        <p className={`${styles.trackTitle} ${isActive ? styles.trackTitleCurrent : ""}`}>
          {track.title}
        </p>
        <p className={styles.trackArtist}>{track.artist ?? "Unknown"}</p>
      </div>

      <span className={styles.colAlbum}>{track.album ?? "—"}</span>

      <div className={styles.rowRight}>
        <span className={styles.rowDur}>{formatTime(track.durationSecs)}</span>
        <motion.button
          className={styles.unlikeBtn}
          onClick={(e) => { e.stopPropagation(); onUnlike(); }}
          whileTap={{ scale: 0.7 }}
          title="いいね解除"
        >
          <RiHeartFill />
        </motion.button>
      </div>
    </motion.div>
  );
}

function WaveIcon() {
  return (
    <div className={styles.wave}>
      {[0, 1, 2].map((i) => (
        <motion.span key={i} className={styles.waveBar}
          animate={{ scaleY: [0.3, 1, 0.3] }}
          transition={{ duration: 0.8, delay: i * 0.15, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
    </div>
  );
}
