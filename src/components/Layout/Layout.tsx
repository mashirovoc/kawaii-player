import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Sidebar } from "../Sidebar/Sidebar";
import { Player } from "../Player/Player";
import { Library } from "../Library/Library";
import { AlbumGrid } from "../AlbumGrid/AlbumGrid";
import { Artists } from "../Artists/Artists";
import { Queue } from "../Queue/Queue";
import { PlaylistView } from "../PlaylistView/PlaylistView";
import { Favorites } from "../Favorites/Favorites";
import { Settings } from "../Settings/Settings";
import { NowPlaying } from "../NowPlaying/NowPlaying";
import { VideoPlayer } from "../VideoPlayer/VideoPlayer";
import { PersistentVideo } from "../PersistentVideo/PersistentVideo";
import { ToastContainer } from "../Toast/Toast";
import { WaveRing } from "../WaveRing/WaveRing";
import { usePlayerStore } from "../../stores/playerStore";
import sleepImg from "../../assets/chara/sleep.png";
import styles from "./Layout.module.css";

const SLEEP_TIMEOUT_MS = 5 * 60 * 1000;

export function Layout() {
  const { activeView, isVideoMode, isSleeping, setIsSleeping, setCharaState } = usePlayerStore();
  const isNowPlaying = activeView === "nowplaying";

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      if (isSleeping) {
        setIsSleeping(false);
        setCharaState("main");
      }
      timer = setTimeout(() => {
        setIsSleeping(true);
        setCharaState("sleep");
      }, SLEEP_TIMEOUT_MS);
    };
    const events = ["mousemove", "keydown", "click", "wheel"];
    events.forEach((e) => window.addEventListener(e, reset));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [isSleeping, setIsSleeping, setCharaState]);

  return (
    <div className={styles.root}>
      {/* Sleep overlay */}
      <AnimatePresence>
        {isSleeping && (
          <motion.div
            className={styles.sleepOverlay}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6 }}
            onClick={() => { setIsSleeping(false); setCharaState("main"); }}
          >
            <motion.img
              src={sleepImg}
              alt="sleeping"
              className={styles.sleepChara}
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ delay: 0.2, type: "spring", stiffness: 200, damping: 20 }}
            />
            <motion.p
              className={styles.sleepText}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ delay: 0.4 }}
            >
              クリックして起こしてね ♥
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Persistent video element — always mounted when video loaded, stays playing on navigate away */}
      <PersistentVideo />

      {/* VideoPlayer controls overlay — position:fixed, only when on nowplaying+video */}
      {isNowPlaying && isVideoMode && <VideoPlayer />}

      {/* ── Audio now-playing page (full-screen, no sidebar/player) ── */}
      <AnimatePresence>
        {isNowPlaying && !isVideoMode && (
          <motion.div
            className={styles.fullscreen}
            key="nowplaying"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <NowPlaying />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Normal layout (sidebar + main + player) ── */}
      {!isNowPlaying && (
        <>
          <div className={styles.body}>
            <Sidebar />
            <main className={styles.main}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeView}
                  className={styles.view}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
                >
                  {activeView === "library"   && <Library />}
                  {activeView === "albums"    && <AlbumGrid />}
                  {activeView === "artists"   && <Artists />}
                  {activeView === "queue"     && <Queue />}
                  {activeView === "favorites" && <Favorites />}
                  {activeView === "playlist"  && <PlaylistView />}
                  {activeView === "settings"  && <Settings />}
                </motion.div>
              </AnimatePresence>
            </main>
          </div>

          <Player />

          {/* Floating WaveRing — only in normal view, embedded WaveRing handles NowPlaying */}
          <WaveRing variant="float" />

          {/* Background decoration */}
          <div className={styles.bgDeco} aria-hidden>
            {[...Array(6)].map((_, i) => (
              <motion.div
                key={i}
                className={styles.bgBlob}
                style={{ left: `${10 + i * 18}%`, top: `${20 + (i % 3) * 25}%` }}
                animate={{ scale: [1, 1.3, 1], opacity: [0.04, 0.09, 0.04] }}
                transition={{ duration: 6 + i * 1.5, delay: i * 0.8, repeat: Infinity, ease: "easeInOut" }}
              />
            ))}
          </div>
        </>
      )}

      <ToastContainer />
    </div>
  );
}
