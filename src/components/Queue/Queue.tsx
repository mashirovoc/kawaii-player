import { useRef } from "react";
import { motion } from "framer-motion";
import { useVirtualizer } from "@tanstack/react-virtual";
import { RiPlayFill, RiListCheck2 } from "react-icons/ri";
import { usePlayerStore, type Track } from "../../stores/playerStore";
import { invokePlay } from "../../hooks/useAudioBridge";
import musicImg from "../../assets/chara/music.png";
import styles from "./Queue.module.css";

function formatTime(secs: number) {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function Queue() {
  const listRef = useRef<HTMLDivElement>(null);
  const { queue, queueIndex, tracks, isPlaying } = usePlayerStore();

  const queueTracks: (Track & { queuePos: number })[] = queue
    .map((id, pos) => {
      const t = tracks.find((tr) => tr.id === id);
      return t ? { ...t, queuePos: pos } : null;
    })
    .filter((t): t is Track & { queuePos: number } => t !== null);

  const virtualizer = useVirtualizer({
    count: queueTracks.length,
    getScrollElement: () => listRef.current,
    estimateSize: () => 56,
    overscan: 8,
  });

  const handleJumpTo = async (pos: number) => {
    const track = queueTracks[pos];
    if (!track) return;
    usePlayerStore.setState({ queueIndex: pos, currentTrack: track, positionSecs: 0 });
    await invokePlay(track);
  };

  if (queue.length === 0) {
    return (
      <div className={styles.empty}>
        <motion.img
          src={musicImg}
          alt="music"
          className={styles.emptyChara}
          animate={{ rotate: [0, 5, -5, 0] }}
          transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
        />
        <p>キューが空です</p>
        <p className={styles.emptyHint}>ライブラリから曲を再生してね ♪</p>
      </div>
    );
  }

  const totalDur = queueTracks.reduce((s, t) => s + t.durationSecs, 0);
  const totalMin = Math.floor(totalDur / 60);

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <RiListCheck2 className={styles.titleIcon} />
          <h1 className={styles.title}>再生キュー</h1>
        </div>
        <p className={styles.meta}>
          {queueTracks.length}曲 · {totalMin}分 · {queueIndex + 1}番目を再生中
        </p>
      </div>

      <div ref={listRef} className={styles.list}>
        <div style={{ height: `${virtualizer.getTotalSize()}px`, position: "relative" }}>
          {virtualizer.getVirtualItems().map((vRow) => {
            const track = queueTracks[vRow.index];
            const isCurrent = vRow.index === queueIndex;
            const isPast = vRow.index < queueIndex;

            return (
              <QueueRow
                key={vRow.key}
                track={track}
                position={vRow.index + 1}
                isCurrent={isCurrent}
                isPast={isPast}
                isPlaying={isCurrent && isPlaying}
                onPlay={() => handleJumpTo(vRow.index)}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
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

interface QueueRowProps {
  track: Track;
  position: number;
  isCurrent: boolean;
  isPast: boolean;
  isPlaying: boolean;
  onPlay: () => void;
  style?: React.CSSProperties;
}

function QueueRow({ track, position, isCurrent, isPast, isPlaying, onPlay, style }: QueueRowProps) {
  return (
    <motion.div
      className={`${styles.row} ${isCurrent ? styles.rowCurrent : ""} ${isPast ? styles.rowPast : ""}`}
      style={style}
      onDoubleClick={onPlay}
      whileHover={{ backgroundColor: "var(--bg-card-hover)" }}
    >
      <div className={styles.rowNum}>
        {isCurrent ? (
          isPlaying ? (
            <WaveIcon />
          ) : (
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
        <p className={`${styles.trackTitle} ${isCurrent ? styles.trackTitleCurrent : ""}`}>
          {track.title}
        </p>
        <p className={styles.trackArtist}>{track.artist ?? "Unknown"}</p>
      </div>

      <span className={styles.rowDur}>{formatTime(track.durationSecs)}</span>
    </motion.div>
  );
}

function WaveIcon() {
  return (
    <div className={styles.wave}>
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className={styles.waveBar}
          animate={{ scaleY: [0.3, 1, 0.3] }}
          transition={{ duration: 0.8, delay: i * 0.15, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
    </div>
  );
}
