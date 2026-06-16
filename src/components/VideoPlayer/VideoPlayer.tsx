import { useRef, useEffect, useCallback, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  RiArrowLeftLine,
  RiPlayFill, RiPauseFill,
  RiReplay10Fill, RiForward10Fill,
  RiFullscreenFill, RiFullscreenExitFill,
  RiPictureInPicture2Fill,
} from "react-icons/ri";
import { usePlayerStore } from "../../stores/playerStore";
import { videoRef } from "../../videoRef";
import styles from "./VideoPlayer.module.css";

function formatTime(secs: number) {
  if (!secs || !isFinite(secs)) return "0:00";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function VideoPlayer() {
  const {
    externalFile, isPlaying, positionSecs,
    setIsPlaying,
    prevView, setActiveView,
  } = usePlayerStore();

  const seekRef = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const [showControls, setShowControls] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPiP, setIsPiP] = useState(false);

  const duration = externalFile?.durationSecs ?? 0;
  const progress = duration > 0 ? (positionSecs / duration) * 100 : 0;

  // Fullscreen change
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // PiP change
  useEffect(() => {
    const onPiP = () => setIsPiP(document.pictureInPictureElement !== null);
    document.addEventListener("enterpictureinpicture", onPiP);
    document.addEventListener("leavepictureinpicture", onPiP);
    return () => {
      document.removeEventListener("enterpictureinpicture", onPiP);
      document.removeEventListener("leavepictureinpicture", onPiP);
    };
  }, []);

  // Auto-hide controls
  const resetHideTimer = useCallback(() => {
    setShowControls(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setShowControls(false), 3000);
  }, []);

  useEffect(() => {
    resetHideTimer();
    return () => clearTimeout(hideTimer.current);
  }, [resetHideTimer]);

  const handlePlayPause = useCallback(async () => {
    const el = videoRef.current;
    if (!el) return;
    if (isPlaying) { el.pause(); setIsPlaying(false); }
    else { await el.play(); setIsPlaying(true); }
  }, [isPlaying, setIsPlaying]);

  const skip = useCallback((secs: number) => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, Math.min(el.duration || 0, el.currentTime + secs));
  }, []);

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!seekRef.current || !duration) return;
    const rect = seekRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const el = videoRef.current;
    if (el) el.currentTime = ratio * duration;
  };

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  };

  const togglePiP = async () => {
    const el = videoRef.current;
    if (!el) { console.warn("PiP: videoRef.current is null"); return; }
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await el.requestPictureInPicture();
      }
    } catch (e) {
      console.error("PiP failed:", e);
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      switch (e.code) {
        case "Space":
          e.preventDefault();
          handlePlayPause();
          resetHideTimer();
          break;
        case "ArrowLeft":
          e.preventDefault();
          skip(-10);
          resetHideTimer();
          break;
        case "ArrowRight":
          e.preventDefault();
          skip(10);
          resetHideTimer();
          break;
        case "KeyF":
          e.preventDefault();
          toggleFullscreen();
          break;
        case "KeyP":
          e.preventDefault();
          togglePiP();
          break;
        case "Escape":
          if (!document.fullscreenElement) {
            setActiveView(prevView === "nowplaying" ? "library" : prevView);
          }
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handlePlayPause, skip, resetHideTimer, prevView, setActiveView]);

  const handleBack = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    setActiveView(prevView === "nowplaying" ? "library" : prevView);
  };

  const title = externalFile?.title ?? "—";
  const artist = externalFile?.artist;

  return (
    // position: fixed so it overlays PersistentVideo and the rest of the UI
    <div
      className={styles.root}
      onMouseMove={resetHideTimer}
      onMouseLeave={() => setShowControls(false)}
    >
      <AnimatePresence>
        {showControls && (
          <motion.div
            className={styles.overlay}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            {/* Top bar */}
            <div className={styles.topBar}>
              <button className={styles.iconBtn} onClick={handleBack} title="戻る">
                <RiArrowLeftLine />
              </button>
              <div className={styles.titleArea}>
                <p className={styles.titleText}>{title}</p>
                {artist && <p className={styles.artistText}>{artist}</p>}
              </div>
            </div>

            {/* Clickable center area for play/pause */}
            <div className={styles.centerArea} onClick={handlePlayPause} />

            {/* Bottom bar */}
            <div className={styles.bottomBar}>
              <div className={styles.seekRow}>
                <span className={styles.timeLabel}>{formatTime(positionSecs)}</span>
                <div ref={seekRef} className={styles.seekTrack} onClick={handleSeek}>
                  <div className={styles.seekFill} style={{ width: `${progress}%` }} />
                  <div className={styles.seekThumb} style={{ left: `${progress}%` }} />
                </div>
                <span className={styles.timeLabel}>{formatTime(duration)}</span>
              </div>

              <div className={styles.btnRow}>
                <button className={styles.iconBtn} onClick={() => skip(-10)} title="10秒戻る (←)">
                  <RiReplay10Fill />
                </button>

                <motion.button
                  className={styles.playBtn}
                  onClick={handlePlayPause}
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.92 }}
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

                <button className={styles.iconBtn} onClick={() => skip(10)} title="10秒進む (→)">
                  <RiForward10Fill />
                </button>

                <div className={styles.btnSpacer} />

                <button
                  className={`${styles.iconBtn} ${isPiP ? styles.iconBtnActive : ""}`}
                  onClick={togglePiP}
                  title="ピクチャーインピクチャー (P)"
                >
                  <RiPictureInPicture2Fill />
                </button>

                <button className={styles.iconBtn} onClick={toggleFullscreen} title={isFullscreen ? "全画面解除 (F)" : "全画面 (F)"}>
                  {isFullscreen ? <RiFullscreenExitFill /> : <RiFullscreenFill />}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
