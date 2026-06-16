import { useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { invoke } from "@tauri-apps/api/core";
import {
  RiArrowLeftLine, RiHeart3Fill, RiHeart3Line,
  RiPlayListLine, RiAddLine,
  RiPlayFill, RiPauseFill, RiSkipBackFill, RiSkipForwardFill,
  RiShuffleFill, RiRepeatFill, RiRepeatOneFill,
  RiBarChartFill,
} from "react-icons/ri";
import { usePlayerStore } from "../../stores/playerStore";
import { invokePlay, toggleLike } from "../../hooks/useAudioBridge";
import { WaveRing } from "../WaveRing/WaveRing";
import chibiImg from "../../assets/chara/chibi.png";
import styles from "./NowPlaying.module.css";

function formatTime(secs: number) {
  if (!secs || !isFinite(secs)) return "0:00";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function NowPlaying() {
  const {
    currentTrack, externalFile, showVisualizer,
    isPlaying, positionSecs,
    repeatMode, shuffle,
    prevView, setActiveView,
    setIsPlaying, setShowVisualizer,
    advanceQueue, retreatQueue,
    setRepeatMode, toggleShuffle,
  } = usePlayerStore();

  const isExternal = !!externalFile;
  const title   = isExternal ? externalFile!.title   : currentTrack?.title ?? "—";
  const artist  = isExternal ? externalFile?.artist   : currentTrack?.artist;
  const album   = isExternal ? externalFile?.album    : currentTrack?.album;
  const artwork = isExternal ? externalFile?.artworkData : currentTrack?.artworkData;
  const duration = isExternal ? externalFile!.durationSecs : currentTrack?.durationSecs ?? 0;
  const progress = duration > 0 ? (positionSecs / duration) * 100 : 0;
  const liked = currentTrack?.liked ?? false;

  const seekRef = useRef<HTMLDivElement>(null);

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!seekRef.current) return;
    const rect = seekRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    invoke("seek_to", { secs: ratio * duration });
  };

  const handlePlayPause = useCallback(async () => {
    if (!currentTrack && !externalFile) return;
    if (isPlaying) {
      await invoke("pause_playback");
      setIsPlaying(false);
    } else {
      await invoke("resume_playback");
      setIsPlaying(true);
    }
  }, [isPlaying, currentTrack, externalFile, setIsPlaying]);

  const handleNext = useCallback(async () => {
    if (isExternal) return;
    const next = advanceQueue();
    if (next) await invokePlay(next);
  }, [isExternal, advanceQueue]);

  const handlePrev = useCallback(async () => {
    if (isExternal) return;
    if (positionSecs > 3) { await invoke("seek_to", { secs: 0 }); return; }
    const prev = retreatQueue();
    if (prev) await invokePlay(prev);
  }, [isExternal, retreatQueue, positionSecs]);

  const cycleRepeat = () => {
    const next: Record<string, "none" | "one" | "all"> = { none: "all", all: "one", one: "none" };
    setRepeatMode(next[repeatMode]);
  };

  const handleBack = () => setActiveView(prevView === "nowplaying" ? "library" : prevView);

  const handleLike = async () => {
    if (!currentTrack) return;
    await toggleLike(currentTrack.id);
  };

  return (
    <div className={styles.root}>
      <button className={styles.backBtn} onClick={handleBack} title="戻る">
        <RiArrowLeftLine />
      </button>

      <div className={styles.layout}>
        {/* ── Left: Artwork ── */}
        <div className={styles.artworkPane}>
          {/* Wave ring behind artwork */}
          {showVisualizer && <WaveRing variant="embed" />}

          <AnimatePresence mode="wait">
            <motion.div
              key={artwork ?? "fallback"}
              className={styles.cover}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
            >
              {artwork ? (
                <img src={artwork} alt="artwork" className={styles.coverImg} />
              ) : (
                <div className={styles.coverFallback}>
                  <img src={chibiImg} alt="" className={styles.coverChipi} />
                </div>
              )}
              {isPlaying && <div className={styles.coverGlow} />}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* ── Right: Info + Controls ── */}
        <div className={styles.infoPane}>
          <AnimatePresence mode="wait">
            <motion.div
              key={title}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              <h1 className={styles.trackTitle}>{title}</h1>
              <p className={styles.trackArtist}>{artist ?? "Unknown Artist"}</p>
              {album && <p className={styles.trackAlbum}>{album}</p>}
            </motion.div>
          </AnimatePresence>

          {/* Action buttons */}
          <div className={styles.actions}>
            {!isExternal && (
              <>
                <button className={styles.actionBtn} onClick={() => setActiveView("queue")} title="キューを表示">
                  <RiPlayListLine />
                </button>
                <motion.button
                  className={`${styles.actionBtn} ${styles.likeBtn} ${liked ? styles.likeBtnActive : ""}`}
                  onClick={handleLike}
                  whileTap={{ scale: 0.7 }}
                  animate={liked ? { scale: [1, 1.4, 1] } : {}}
                  transition={{ type: "spring", stiffness: 400, damping: 10 }}
                  title={liked ? "いいね解除" : "いいね"}
                >
                  {liked ? <RiHeart3Fill /> : <RiHeart3Line />}
                </motion.button>
                <button className={styles.actionBtn} title="プレイリストに追加">
                  <RiAddLine />
                </button>
              </>
            )}
            <button
              className={`${styles.actionBtn} ${showVisualizer ? styles.likeBtnActive : ""}`}
              onClick={() => setShowVisualizer(!showVisualizer)}
              title={showVisualizer ? "ビジュアライザーを非表示" : "ビジュアライザーを表示"}
            >
              <RiBarChartFill />
            </button>
          </div>

          {/* Seek bar */}
          <div className={styles.seekWrap}>
            <span className={styles.timeLabel}>{formatTime(positionSecs)}</span>
            <div ref={seekRef} className={styles.seekTrack} onClick={handleSeek}>
              <div className={styles.seekFill} style={{ width: `${progress}%` }} />
              <div className={styles.seekThumb} style={{ left: `${progress}%` }} />
            </div>
            <span className={styles.timeLabel}>{formatTime(duration)}</span>
          </div>

          {/* Playback controls */}
          <div className={styles.controls}>
            <CtrlBtn
              icon={<RiShuffleFill />}
              active={shuffle && !isExternal}
              disabled={isExternal}
              onClick={isExternal ? undefined : toggleShuffle}
              size="sm"
            />
            <CtrlBtn icon={<RiSkipBackFill />} disabled={isExternal} onClick={handlePrev} size="md" />

            <motion.button
              className={styles.playBtn}
              onClick={handlePlayPause}
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.93 }}
              transition={{ type: "spring", stiffness: 400, damping: 17 }}
            >
              <AnimatePresence mode="wait">
                <motion.span
                  key={isPlaying ? "pause" : "play"}
                  initial={{ scale: 0, rotate: -90 }}
                  animate={{ scale: 1, rotate: 0 }}
                  exit={{ scale: 0, rotate: 90 }}
                  transition={{ duration: 0.15 }}
                >
                  {isPlaying ? <RiPauseFill /> : <RiPlayFill />}
                </motion.span>
              </AnimatePresence>
            </motion.button>

            <CtrlBtn icon={<RiSkipForwardFill />} disabled={isExternal} onClick={handleNext} size="md" />
            <CtrlBtn
              icon={repeatMode === "one" ? <RiRepeatOneFill /> : <RiRepeatFill />}
              active={repeatMode !== "none" && !isExternal}
              disabled={isExternal}
              onClick={isExternal ? undefined : cycleRepeat}
              size="sm"
            />
          </div>

          {isExternal && (
            <p className={styles.externalNote}>♪ ライブラリ外のファイルです</p>
          )}
        </div>
      </div>
    </div>
  );
}

function CtrlBtn({
  icon, active, disabled, onClick, size,
}: {
  icon: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  size: "sm" | "md";
}) {
  return (
    <motion.button
      className={`${styles.ctrlBtn} ${styles[`ctrlBtn_${size}`]} ${active ? styles.ctrlBtnActive : ""}`}
      onClick={onClick}
      disabled={disabled}
      whileHover={!disabled ? { scale: 1.12 } : {}}
      whileTap={!disabled ? { scale: 0.88 } : {}}
    >
      {icon}
    </motion.button>
  );
}
