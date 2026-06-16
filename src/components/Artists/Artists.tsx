import { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  RiUserFill, RiArrowLeftLine, RiSearchLine, RiPlayFill,
  RiHeartFill, RiHeartLine,
} from "react-icons/ri";
import { usePlayerStore, type Track } from "../../stores/playerStore";
import { invokePlay, loadArtwork, toggleLike } from "../../hooks/useAudioBridge";
import { WaveIcon } from "../WaveIcon/WaveIcon";
import { addToast } from "../Toast/Toast";
import styles from "./Artists.module.css";

function formatTime(secs: number) {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function formatTotalTime(secs: number) {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  return h > 0 ? `${h}時間${m}分` : `${m}分`;
}

interface ArtistInfo {
  name: string;
  trackCount: number;
  albumCount: number;
  totalSecs: number;
  artworkData?: string;
}

const AVATAR_COLORS = [
  "#E91E8C", "#C2185B", "#9C27B0", "#673AB7",
  "#3F51B5", "#2196F3", "#00BCD4", "#009688",
];

function avatarColor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export function Artists() {
  const tracks = usePlayerStore((s) => s.tracks);
  const { currentTrack, isPlaying, setQueue } = usePlayerStore();
  const [query, setQuery] = useState("");
  const [selectedArtist, setSelectedArtist] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const artists = useMemo<ArtistInfo[]>(() => {
    const map = new Map<string, { tracks: Track[] }>();
    for (const t of tracks) {
      const name = t.artist ?? "Unknown Artist";
      if (!map.has(name)) map.set(name, { tracks: [] });
      map.get(name)!.tracks.push(t);
    }
    return Array.from(map.entries())
      .map(([name, { tracks: ts }]) => ({
        name,
        trackCount: ts.length,
        albumCount: new Set(ts.map((t) => t.album ?? "")).size,
        totalSecs: ts.reduce((s, t) => s + t.durationSecs, 0),
        artworkData: ts.find((t) => t.artworkData)?.artworkData,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "ja"));
  }, [tracks]);

  const filtered = useMemo(
    () => artists.filter((a) => a.name.toLowerCase().includes(query.toLowerCase())),
    [artists, query],
  );

  const artistTracks = useMemo(() => {
    if (!selectedArtist) return [];
    return tracks.filter((t) => (t.artist ?? "Unknown Artist") === selectedArtist);
  }, [selectedArtist, tracks]);

  if (selectedArtist !== null) {
    return (
      <ArtistDetail
        artistName={selectedArtist}
        tracks={artistTracks}
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        onBack={() => setSelectedArtist(null)}
        onPlay={(track, idx) => {
          const ids = artistTracks.map((t) => t.id);
          setQueue(ids, idx);
          invokePlay(track);
        }}
        listRef={listRef}
      />
    );
  }

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <h1 className={styles.title}>アーティスト</h1>
          <div className={styles.searchWrap}>
            <RiSearchLine className={styles.searchIcon} />
            <input
              type="text"
              placeholder="検索..."
              className={styles.search}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
        <p className={styles.meta}>{artists.length}アーティスト</p>
      </div>

      {artists.length === 0 ? (
        <motion.div className={styles.empty} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <RiUserFill className={styles.emptyIcon} />
          <p>ライブラリに曲を追加してね ♪</p>
        </motion.div>
      ) : (
        <div className={styles.grid}>
          <AnimatePresence mode="popLayout">
            {filtered.map((artist, i) => (
              <motion.div
                key={artist.name}
                className={styles.card}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ delay: Math.min(i * 0.02, 0.3), duration: 0.22 }}
                onClick={() => setSelectedArtist(artist.name)}
                whileHover={{ y: -4 }}
                whileTap={{ scale: 0.97 }}
              >
                <div
                  className={styles.avatar}
                  style={{ background: `radial-gradient(circle at 40% 35%, ${avatarColor(artist.name)}cc, ${avatarColor(artist.name)}44)` }}
                >
                  {artist.artworkData ? (
                    <img src={artist.artworkData} alt={artist.name} className={styles.avatarImg} />
                  ) : (
                    <span className={styles.avatarLetter}>
                      {artist.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <p className={styles.artistName}>{artist.name}</p>
                <p className={styles.artistMeta}>
                  {artist.trackCount}曲 · {artist.albumCount}アルバム
                </p>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

function ArtistDetail({
  artistName, tracks, currentTrack, isPlaying, onBack, onPlay, listRef,
}: {
  artistName: string;
  tracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  onBack: () => void;
  onPlay: (track: Track, idx: number) => void;
  listRef: React.RefObject<HTMLDivElement | null>;
}) {
  const albums = useMemo(() => {
    const map = new Map<string, Track[]>();
    for (const t of tracks) {
      const key = t.album ?? "Unknown Album";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(t);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b, "ja"));
  }, [tracks]);

  const totalSecs = tracks.reduce((s, t) => s + t.durationSecs, 0);

  const virtualizer = useVirtualizer({
    count: tracks.length,
    getScrollElement: () => listRef.current,
    estimateSize: () => 56,
    overscan: 8,
  });

  const handleToggleLike = async (trackId: string) => {
    const result = await toggleLike(trackId);
    if (result === null) addToast({ message: "エラーが発生しました", type: "error" });
  };

  return (
    <motion.div
      className={styles.detail}
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
    >
      <div className={styles.detailHeader}>
        <motion.button
          className={styles.backBtn}
          onClick={onBack}
          whileHover={{ x: -3 }}
          whileTap={{ scale: 0.95 }}
        >
          <RiArrowLeftLine />
          <span>アーティスト</span>
        </motion.button>

        <div className={styles.artistHero}>
          <div
            className={styles.heroAvatar}
            style={{ background: `radial-gradient(circle at 35% 30%, ${avatarColor(artistName)}cc, ${avatarColor(artistName)}22)` }}
          >
            <span className={styles.heroLetter}>{artistName.charAt(0).toUpperCase()}</span>
          </div>
          <div className={styles.heroInfo}>
            <h1 className={styles.heroName}>{artistName}</h1>
            <p className={styles.heroMeta}>
              {tracks.length}曲 · {albums.length}アルバム · {formatTotalTime(totalSecs)}
            </p>
            <motion.button
              className={styles.playAllBtn}
              onClick={() => {
                if (tracks.length > 0) onPlay(tracks[0], 0);
              }}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
            >
              <RiPlayFill />
              すべて再生
            </motion.button>
          </div>
        </div>
      </div>

      <div ref={listRef} className={styles.detailList}>
        <div style={{ height: `${virtualizer.getTotalSize()}px`, position: "relative" }}>
          {virtualizer.getVirtualItems().map((vRow) => {
            const track = tracks[vRow.index];
            const isActive = currentTrack?.id === track.id;
            const isTrackPlaying = isPlaying && isActive;
            return (
              <ArtistTrackRow
                key={vRow.key}
                track={track}
                index={vRow.index}
                isActive={isActive}
                isPlaying={isTrackPlaying}
                onPlay={() => onPlay(track, vRow.index)}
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
      </div>
    </motion.div>
  );
}

function ArtistTrackRow({
  track, index, isActive, isPlaying, onPlay, onToggleLike, style,
}: {
  track: Track;
  index: number;
  isActive: boolean;
  isPlaying: boolean;
  onPlay: () => void;
  onToggleLike: () => void;
  style?: React.CSSProperties;
}) {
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
      <div className={styles.rowNum}>
        <AnimatePresence mode="wait">
          {isPlaying ? (
            <motion.div key="wave" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <WaveIcon />
            </motion.div>
          ) : hovered || isActive ? (
            <motion.button key="play" className={styles.playBtnSm} onClick={onPlay}
              initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
              transition={{ duration: 0.12 }} whileTap={{ scale: 0.8 }}>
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
          <img src={track.artworkData} alt="" className={styles.artworkImg} />
        ) : (
          <div className={styles.artworkFallback} />
        )}
      </div>

      <div className={styles.rowMeta}>
        <p className={`${styles.trackTitle} ${isActive ? styles.trackTitleActive : ""}`}>
          {track.title}
        </p>
        <p className={styles.trackAlbum}>{track.album ?? "Unknown Album"}</p>
      </div>

      <div className={styles.rowRight}>
        <span className={styles.durText}>{formatTime(track.durationSecs)}</span>
        <button
          className={`${styles.heartBtn} ${track.liked ? styles.heartBtnActive : ""} ${hovered || track.liked ? styles.heartBtnVisible : ""}`}
          onClick={(e) => { e.stopPropagation(); onToggleLike(); }}
        >
          {track.liked ? <RiHeartFill /> : <RiHeartLine />}
        </button>
      </div>
    </div>
  );
}
