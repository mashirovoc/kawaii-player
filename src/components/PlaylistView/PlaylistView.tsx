import { useEffect, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { invoke } from "@tauri-apps/api/core";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  RiPlayFill, RiDeleteBin6Line, RiPlayListFill, RiEditLine,
} from "react-icons/ri";
import { usePlayerStore, type Track } from "../../stores/playerStore";
import { invokePlay, loadPlaylists, loadArtwork } from "../../hooks/useAudioBridge";
import { addToast } from "../Toast/Toast";
import { WaveIcon } from "../WaveIcon/WaveIcon";
import styles from "./PlaylistView.module.css";

function formatTime(secs: number) {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function PlaylistView() {
  const { activePlaylistId, playlists, setQueue, currentTrack, isPlaying, setActiveView } = usePlayerStore();
  const [playlistTracks, setPlaylistTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  const playlist = playlists.find((p) => p.id === activePlaylistId);

  useEffect(() => {
    if (!activePlaylistId) return;
    setLoading(true);
    invoke<Array<{
      id: string; path: string; title: string;
      artist?: string; album?: string; track_number?: number;
      year?: number; duration_secs: number; artwork_path?: string;
      date_added: string; play_count: number; liked?: boolean;
    }>>("get_playlist_tracks", { playlistId: activePlaylistId })
      .then((raw) => {
        const tracks: Track[] = raw.map((r) => ({
          id: r.id, path: r.path, title: r.title,
          artist: r.artist, album: r.album,
          trackNumber: r.track_number, year: r.year,
          durationSecs: r.duration_secs, artworkPath: r.artwork_path,
          dateAdded: r.date_added, playCount: r.play_count,
          liked: r.liked ?? false,
        }));
        setPlaylistTracks(tracks);
      })
      .catch(() => setPlaylistTracks([]))
      .finally(() => setLoading(false));
  }, [activePlaylistId]);

  // アートワークがロードされたらローカルリストに反映
  const updateArtwork = useCallback((trackId: string, data: string) => {
    setPlaylistTracks((prev) =>
      prev.map((t) => (t.id === trackId ? { ...t, artworkData: data } : t))
    );
  }, []);

  const virtualizer = useVirtualizer({
    count: playlistTracks.length,
    getScrollElement: () => listRef.current,
    estimateSize: () => 56,
    overscan: 8,
  });

  const handlePlay = async (track: Track, index: number) => {
    const ids = playlistTracks.map((t) => t.id);
    setQueue(ids, index);
    await invokePlay(track);
  };

  const handleRemove = useCallback(async (trackId: string) => {
    if (!activePlaylistId) return;
    try {
      await invoke("remove_track_from_playlist", { playlistId: activePlaylistId, trackId });
      setPlaylistTracks((prev) => prev.filter((t) => t.id !== trackId));
      await loadPlaylists();
      addToast({ message: "曲を削除しました", type: "success" });
    } catch (e) {
      addToast({ message: `エラー: ${e}`, type: "error" });
    }
  }, [activePlaylistId]);

  const handleDeletePlaylist = async () => {
    if (!activePlaylistId || !playlist) return;
    if (!window.confirm(`「${playlist.name}」を削除しますか？`)) return;
    try {
      await invoke("delete_playlist", { id: activePlaylistId });
      await loadPlaylists();
      setActiveView("library");
      addToast({ message: `「${playlist.name}」を削除しました`, type: "success" });
    } catch (e) {
      addToast({ message: `エラー: ${e}`, type: "error" });
    }
  };

  const handleRename = async () => {
    if (!activePlaylistId || !newName.trim()) return;
    try {
      await invoke("rename_playlist", { id: activePlaylistId, name: newName.trim() });
      await loadPlaylists();
      setRenaming(false);
      addToast({ message: "名前を変更しました ♪", type: "success" });
    } catch (e) {
      addToast({ message: `エラー: ${e}`, type: "error" });
    }
  };

  if (!playlist) {
    return (
      <div className={styles.empty}>
        <RiPlayListFill className={styles.emptyIcon} />
        <p>プレイリストが見つかりません</p>
      </div>
    );
  }

  const totalDur = playlistTracks.reduce((s, t) => s + t.durationSecs, 0);

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div className={styles.titleRow}>
          {renaming ? (
            <motion.div className={styles.renameWrap} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <input
                autoFocus
                className={styles.renameInput}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleRename();
                  if (e.key === "Escape") setRenaming(false);
                }}
                placeholder="プレイリスト名"
              />
              <button className={styles.renameOk} onClick={handleRename}>OK</button>
              <button className={styles.renameCancel} onClick={() => setRenaming(false)}>キャンセル</button>
            </motion.div>
          ) : (
            <>
              {playlist.imageData ? (
                <img src={playlist.imageData} alt={playlist.name} className={styles.playlistCover} />
              ) : (
                <RiPlayListFill className={styles.titleIcon} />
              )}
              <h1 className={styles.title}>{playlist.name}</h1>
              <motion.button className={styles.iconBtn}
                onClick={() => { setRenaming(true); setNewName(playlist.name); }}
                whileHover={{ scale: 1.15 }} whileTap={{ scale: 0.9 }}>
                <RiEditLine />
              </motion.button>
              <motion.button className={`${styles.iconBtn} ${styles.deleteBtn}`}
                onClick={handleDeletePlaylist}
                whileHover={{ scale: 1.15 }} whileTap={{ scale: 0.9 }}>
                <RiDeleteBin6Line />
              </motion.button>
            </>
          )}
        </div>
        {playlist.description && (
          <p className={styles.description}>{playlist.description}</p>
        )}
        <p className={styles.meta}>{playlistTracks.length}曲 · {Math.floor(totalDur / 60)}分</p>
      </div>

      <div ref={listRef} className={styles.list}>
        {loading ? (
          <div className={styles.loading}>
            <motion.div className={styles.loadingDot}
              animate={{ scale: [1, 1.5, 1], opacity: [0.4, 1, 0.4] }}
              transition={{ duration: 1, repeat: Infinity }} />
          </div>
        ) : playlistTracks.length === 0 ? (
          <motion.div className={styles.emptyList} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <RiPlayListFill className={styles.emptyIcon} />
            <p>ライブラリから曲を追加してね ♪</p>
          </motion.div>
        ) : (
          <div style={{ height: `${virtualizer.getTotalSize()}px`, position: "relative" }}>
            {virtualizer.getVirtualItems().map((vRow) => {
              const track = playlistTracks[vRow.index];
              return (
                <PlaylistTrackRow
                  key={vRow.key}
                  track={track}
                  index={vRow.index}
                  isActive={currentTrack?.id === track.id}
                  isPlaying={isPlaying && currentTrack?.id === track.id}
                  onPlay={() => handlePlay(track, vRow.index)}
                  onRemove={() => handleRemove(track.id)}
                  onArtworkLoad={updateArtwork}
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
    </div>
  );
}

interface PlaylistTrackRowProps {
  track: Track;
  index: number;
  isActive: boolean;
  isPlaying: boolean;
  onPlay: () => void;
  onRemove: () => void;
  onArtworkLoad: (id: string, data: string) => void;
  style?: React.CSSProperties;
}

function PlaylistTrackRow({ track, index, isActive, isPlaying, onPlay, onRemove, onArtworkLoad, style }: PlaylistTrackRowProps) {
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (track.artworkData || !track.artworkPath) return;
    const t = setTimeout(() => {
      loadArtwork(track.artworkPath!, track.id).then((data) => {
        if (data) onArtworkLoad(track.id, data);
      });
    }, 80);
    return () => clearTimeout(t);
  }, [track.id]);

  return (
    <div
      className={`${styles.row} ${isActive ? styles.rowCurrent : ""} ${hovered ? styles.rowHovered : ""}`}
      style={style}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onDoubleClick={onPlay}
    >
      <div className={styles.rowNum}>
        <AnimatePresence mode="wait">
          {isPlaying ? (
            <motion.div key="wave" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <WaveIcon />
            </motion.div>
          ) : hovered || isActive ? (
            <motion.button key="play" className={styles.playBtn} onClick={onPlay}
              initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
              transition={{ duration: 0.12 }} whileTap={{ scale: 0.85 }}>
              <RiPlayFill />
            </motion.button>
          ) : (
            <motion.span key="num" className={styles.numText}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {index + 1}
            </motion.span>
          )}
        </AnimatePresence>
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
        <span className={styles.durText}>{formatTime(track.durationSecs)}</span>
        <button
          className={`${styles.removeBtn} ${hovered ? styles.removeBtnVisible : ""}`}
          onClick={(e) => { e.stopPropagation(); onRemove(); }}
          title="削除"
        >
          <RiDeleteBin6Line />
        </button>
      </div>
    </div>
  );
}

