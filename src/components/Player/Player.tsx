import { useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { invoke } from "@tauri-apps/api/core";
import {
  RiPlayFill, RiPauseFill, RiSkipBackFill, RiSkipForwardFill,
  RiShuffleFill, RiRepeatFill, RiRepeatOneFill,
  RiVolumeUpFill, RiVolumeMuteFill, RiHeart3Fill, RiHeart3Line,
  RiBarChartFill,
} from "react-icons/ri";
import { usePlayerStore } from "../../stores/playerStore";
import { invokePlay, toggleLike } from "../../hooks/useAudioBridge";
import { useOSIntegration } from "../../hooks/useOSIntegration";
import { videoRef } from "../../videoRef";
import chibiImg from "../../assets/chara/chibi.png";
import styles from "./Player.module.css";

function formatTime(secs: number) {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function Player() {
  const {
    currentTrack, externalFile, isVideoMode,
    isPlaying, positionSecs, volume, repeatMode, shuffle,
    setIsPlaying, setVolume, setRepeatMode, toggleShuffle,
    advanceQueue, retreatQueue, showVisualizer, setShowVisualizer,
    openNowPlaying,
  } = usePlayerStore();

  const prevVolumeRef = useRef(volume > 0 ? volume : 0.8);
  const seekRef = useRef<HTMLDivElement>(null);
  const rawDuration = isVideoMode
    ? (videoRef.current?.duration ?? 0)
    : (externalFile ? externalFile.durationSecs : currentTrack?.durationSecs ?? 0);
  const duration = rawDuration;
  const progress = duration > 0 ? (positionSecs / duration) * 100 : 0;
  const isMuted = volume === 0;

  const handleSeek = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (!seekRef.current || !duration) return;
    const rect = seekRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const target = ratio * duration;
    if (isVideoMode && videoRef.current) {
      videoRef.current.currentTime = target;
    } else {
      await invoke("seek_to", { secs: target });
    }
  };

  const handlePlayPause = useCallback(async () => {
    if (isVideoMode && videoRef.current) {
      if (isPlaying) { videoRef.current.pause(); setIsPlaying(false); }
      else { await videoRef.current.play(); setIsPlaying(true); }
      return;
    }
    if (!currentTrack && !externalFile) return;
    if (isPlaying) {
      await invoke("pause_playback");
      setIsPlaying(false);
    } else {
      await invoke("resume_playback");
      setIsPlaying(true);
    }
  }, [isVideoMode, currentTrack, externalFile, isPlaying, setIsPlaying]);

  const handleNext = useCallback(async () => {
    const next = advanceQueue();
    if (next) await invokePlay(next);
  }, [advanceQueue]);

  const handlePrev = useCallback(async () => {
    const prev = retreatQueue();
    if (prev) {
      if (positionSecs > 3) {
        await invoke("seek_to", { secs: 0 });
      } else {
        await invokePlay(prev);
      }
    }
  }, [retreatQueue, positionSecs]);

  const handleMuteToggle = useCallback(() => {
    if (isMuted) {
      setVolume(prevVolumeRef.current);
    } else {
      prevVolumeRef.current = volume;
      setVolume(0);
    }
  }, [isMuted, volume, setVolume]);

  const handleLike = useCallback(async () => {
    if (!currentTrack) return;
    await toggleLike(currentTrack.id);
  }, [currentTrack]);

  const cycleRepeat = () => {
    const next: Record<string, "none" | "one" | "all"> = { none: "all", all: "one", one: "none" };
    setRepeatMode(next[repeatMode]);
  };

  // OS integration: tray, SMTC, notifications
  useOSIntegration(handlePlayPause, handleNext, handlePrev);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      switch (e.code) {
        case "Space":
          e.preventDefault();
          handlePlayPause();
          break;
        case "KeyM":
          handleMuteToggle();
          break;
        // Media keys / Function keys
        case "MediaPlayPause":
        case "F2":
          e.preventDefault();
          handlePlayPause();
          break;
        case "MediaTrackNext":
        case "F3":
          e.preventDefault();
          handleNext();
          break;
        case "MediaTrackPrevious":
        case "F1":
          e.preventDefault();
          handlePrev();
          break;
        case "AudioVolumeMute":
        case "F6":
          handleMuteToggle();
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handlePlayPause, handleNext, handlePrev, handleMuteToggle]);

  const artwork = externalFile?.artworkData ?? currentTrack?.artworkData ?? null;
  const liked = currentTrack?.liked ?? false;
  const hasMedia = !!(currentTrack || externalFile);

  return (
    <motion.footer
      className={styles.player}
      initial={{ y: 100 }}
      animate={{ y: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 26, delay: 0.1 }}
    >
      {/* シークバー */}
      <div ref={seekRef} className={styles.seekTrack} onClick={handleSeek}>
        <motion.div className={styles.seekFill} style={{ width: `${progress}%` }} />
        <motion.div className={styles.seekThumb} style={{ left: `${progress}%` }} whileHover={{ scale: 1.6 }} />
      </div>

      <div className={styles.inner}>
        {/* 左: 曲情報 + like */}
        <div className={styles.trackInfo}>
          <AnimatePresence mode="wait">
            {(currentTrack || externalFile) ? (
              <motion.div
                key={currentTrack?.id ?? externalFile?.path ?? "ext"}
                className={styles.trackDetails}
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 16 }}
                transition={{ duration: 0.25 }}
                onClick={openNowPlaying}
                style={{ cursor: "pointer" }}
                title="Now Playing を開く"
              >
                <div className={styles.artwork}>
                  {artwork ? (
                    <img src={artwork} alt="artwork" className={styles.artworkImg} />
                  ) : (
                    <div className={styles.artworkFallback}>
                      <img src={chibiImg} alt="chara" className={styles.artworkChara} />
                    </div>
                  )}
                  {isPlaying && (
                    <div className={styles.artworkWave}>
                      {[0, 1, 2, 3].map((i) => (
                        <motion.span
                          key={i}
                          className={styles.artworkWaveBar}
                          animate={{ height: ["6px", "22px", "6px"] }}
                          transition={{ duration: 0.8, delay: i * 0.12, repeat: Infinity, ease: "easeInOut" }}
                        />
                      ))}
                    </div>
                  )}
                </div>
                <div className={styles.meta}>
                  <p className={styles.title}>
                    {externalFile ? externalFile.title : currentTrack!.title}
                  </p>
                  <p className={styles.artist}>
                    {externalFile ? (externalFile.artist ?? "Unknown Artist") : (currentTrack!.artist ?? "Unknown Artist")}
                  </p>
                </div>
              </motion.div>
            ) : (
              <motion.div key="empty" className={styles.trackEmpty} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <img src={chibiImg} alt="chara" className={styles.emptyChara} />
                <p className={styles.emptyText}>曲を選んでね ♪</p>
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            className={`${styles.likeBtn} ${liked ? styles.likeBtnActive : ""}`}
            onClick={handleLike}
            whileTap={{ scale: 0.7 }}
            animate={liked ? { scale: [1, 1.4, 1] } : {}}
            transition={{ type: "spring", stiffness: 400, damping: 10 }}
          >
            {liked ? <RiHeart3Fill /> : <RiHeart3Line />}
          </motion.button>
        </div>

        {/* 中央: コントロール */}
        <div className={styles.controls}>
          <div className={styles.buttons}>
            <ControlBtn icon={<RiShuffleFill />} active={shuffle} onClick={toggleShuffle} size="sm" />
            <ControlBtn icon={<RiSkipBackFill />} onClick={handlePrev} size="md" />

            <motion.button
              className={styles.playBtn}
              onClick={handlePlayPause}
              disabled={!hasMedia}
              whileHover={{ scale: hasMedia ? 1.08 : 1 }}
              whileTap={{ scale: hasMedia ? 0.92 : 1 }}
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

            <ControlBtn icon={<RiSkipForwardFill />} onClick={handleNext} size="md" />
            <ControlBtn
              icon={repeatMode === "one" ? <RiRepeatOneFill /> : <RiRepeatFill />}
              active={repeatMode !== "none"}
              onClick={cycleRepeat}
              size="sm"
            />
          </div>

          <div className={styles.timeRow}>
            <span className={styles.time}>{formatTime(positionSecs)}</span>
            <span className={styles.timeSep}>/</span>
            <span className={styles.time}>{formatTime(duration)}</span>
          </div>
        </div>

        {/* 右: 音量 + ビジュアライザートグル */}
        <div className={styles.volumeArea}>
          <motion.button
            className={`${styles.volBtn} ${showVisualizer ? styles.volBtnActive : ""}`}
            onClick={() => setShowVisualizer(!showVisualizer)}
            whileHover={{ scale: 1.15 }}
            whileTap={{ scale: 0.9 }}
            title="ビジュアライザー"
          >
            <RiBarChartFill />
          </motion.button>
          <motion.button
            className={`${styles.volBtn} ${isMuted ? styles.volBtnMuted : ""}`}
            onClick={handleMuteToggle}
            whileHover={{ scale: 1.15 }}
            whileTap={{ scale: 0.9 }}
            title={isMuted ? "ミュート解除 (M)" : "ミュート (M)"}
          >
            {isMuted ? <RiVolumeMuteFill /> : <RiVolumeUpFill />}
          </motion.button>
          <input
            type="range" min={0} max={1} step={0.01} value={volume}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (v > 0) prevVolumeRef.current = v;
              setVolume(v);
            }}
            className={styles.volSlider}
          />
        </div>
      </div>
    </motion.footer>
  );
}

interface ControlBtnProps {
  icon: React.ReactNode;
  onClick: () => void;
  active?: boolean;
  size?: "sm" | "md";
}

function ControlBtn({ icon, onClick, active, size = "md" }: ControlBtnProps) {
  return (
    <motion.button
      className={`${styles.ctrlBtn} ${styles[`ctrlBtn_${size}`]} ${active ? styles.ctrlBtnActive : ""}`}
      onClick={onClick}
      whileHover={{ scale: 1.15 }}
      whileTap={{ scale: 0.85 }}
      transition={{ type: "spring", stiffness: 400, damping: 17 }}
    >
      {icon}
    </motion.button>
  );
}
