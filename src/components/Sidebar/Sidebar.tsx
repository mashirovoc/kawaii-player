import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  RiMusicFill, RiAlbumFill, RiUserFill, RiPlayListFill,
  RiAddCircleFill, RiSettings3Fill, RiHeartFill,
  RiListCheck2,
} from "react-icons/ri";
import { usePlayerStore } from "../../stores/playerStore";
import { loadPlaylists } from "../../hooks/useAudioBridge";
import { PlaylistModal } from "../PlaylistModal/PlaylistModal";
import styles from "./Sidebar.module.css";

const NAV_ITEMS = [
  { id: "library",   icon: RiMusicFill,   label: "ライブラリ" },
  { id: "albums",    icon: RiAlbumFill,   label: "アルバム" },
  { id: "artists",   icon: RiUserFill,    label: "アーティスト" },
  { id: "queue",     icon: RiListCheck2,  label: "再生キュー" },
  { id: "favorites", icon: RiHeartFill,   label: "お気に入り" },
] as const;

export function Sidebar() {
  const { activeView, setActiveView, playlists, setActivePlaylist, activePlaylistId } = usePlayerStore();
  const [modalOpen, setModalOpen] = useState(false);

  const handleModalClose = async () => {
    setModalOpen(false);
    await loadPlaylists();
  };

  return (
    <>
      <motion.aside
        className={styles.sidebar}
        initial={{ x: -240 }}
        animate={{ x: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 26 }}
      >
        {/* メインナビ */}
        <nav className={styles.nav}>
          <p className={styles.sectionLabel}>メニュー</p>
          {NAV_ITEMS.map((item) => (
            <NavButton
              key={item.id}
              icon={<item.icon />}
              label={item.label}
              active={activeView === item.id}
              onClick={() => { setActiveView(item.id as any); setActivePlaylist(null); }}
            />
          ))}
        </nav>

        {/* プレイリスト */}
        <div className={styles.playlistSection}>
          <div className={styles.playlistHeader}>
            <p className={styles.sectionLabel}>プレイリスト</p>
            <motion.button
              className={styles.addBtn}
              onClick={() => setModalOpen(true)}
              whileHover={{ scale: 1.2, rotate: 90 }}
              whileTap={{ scale: 0.9 }}
              transition={{ type: "spring", stiffness: 400, damping: 17 }}
              title="新しいプレイリスト"
            >
              <RiAddCircleFill />
            </motion.button>
          </div>
          <div className={styles.playlists}>
            <AnimatePresence>
              {playlists.length === 0 ? (
                <motion.p
                  key="empty"
                  className={styles.emptyHint}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                >
                  ＋ で作成してね
                </motion.p>
              ) : (
                playlists.map((pl) => (
                  <motion.div
                    key={pl.id}
                    className={`${styles.playlistRow} ${activeView === "playlist" && activePlaylistId === pl.id ? styles.playlistRowActive : ""}`}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    onClick={() => { setActiveView("playlist"); setActivePlaylist(pl.id); }}
                    whileHover={{ x: 4 }}
                    transition={{ type: "spring", stiffness: 400, damping: 20 }}
                  >
                    {pl.imageData ? (
                      <img src={pl.imageData} alt={pl.name} className={styles.playlistThumb} />
                    ) : (
                      <RiPlayListFill className={styles.playlistIcon} />
                    )}
                    <span className={styles.playlistName}>{pl.name}</span>
                    <span className={styles.playlistCount}>{pl.trackCount}</span>
                    {activeView === "playlist" && activePlaylistId === pl.id && (
                      <motion.div
                        className={styles.activeIndicator}
                        layoutId="playlistActive"
                        transition={{ type: "spring", stiffness: 350, damping: 30 }}
                      />
                    )}
                  </motion.div>
                ))
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* 下部: 設定 */}
        <div className={styles.bottom}>
          <div className={styles.bottomNav}>
            <NavButton
              icon={<RiSettings3Fill />}
              label="設定"
              active={activeView === "settings"}
              onClick={() => { setActiveView("settings"); setActivePlaylist(null); }}
            />
          </div>
        </div>
      </motion.aside>

      <PlaylistModal open={modalOpen} onClose={handleModalClose} />
    </>
  );
}

interface NavButtonProps {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}

function NavButton({ icon, label, active, onClick }: NavButtonProps) {
  return (
    <motion.button
      className={`${styles.navBtn} ${active ? styles.navBtnActive : ""}`}
      onClick={onClick}
      whileHover={{ x: 4 }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: "spring", stiffness: 400, damping: 20 }}
    >
      <span className={styles.navIcon}>{icon}</span>
      <span className={styles.navLabel}>{label}</span>
      {active && (
        <motion.div
          className={styles.activeIndicator}
          layoutId="activeIndicator"
          transition={{ type: "spring", stiffness: 350, damping: 30 }}
        />
      )}
    </motion.button>
  );
}
