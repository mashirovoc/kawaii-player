import { useMemo, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { RiPlayFill } from "react-icons/ri";
import { usePlayerStore, type Track } from "../../stores/playerStore";
import { invokePlay, loadArtwork } from "../../hooks/useAudioBridge";
import pieceImg from "../../assets/chara/piece.png";
import styles from "./AlbumGrid.module.css";

interface AlbumInfo {
  key: string;
  name: string;
  artist?: string;
  tracks: Track[];
  representativeTrackId: string;
  artworkPath?: string;
  artwork?: string;
}

export function AlbumGrid() {
  const tracks = usePlayerStore((s) => s.tracks);
  const { setQueue, currentTrack } = usePlayerStore();

  const albums = useMemo<AlbumInfo[]>(() => {
    const map = new Map<string, AlbumInfo>();
    for (const track of tracks) {
      const albumName = track.album ?? "Unknown Album";
      const key = albumName;
      if (!map.has(key)) {
        map.set(key, {
          key,
          name: albumName,
          artist: track.albumArtist ?? track.artist,
          tracks: [],
          representativeTrackId: track.id,
          artworkPath: track.artworkPath,
          artwork: track.artworkData,
        });
      }
      const entry = map.get(key)!;
      entry.tracks.push(track);
      // アートワークがある最初のトラックを代表に
      if (!entry.artwork && track.artworkData) entry.artwork = track.artworkData;
      if (!entry.artworkPath && track.artworkPath) {
        entry.artworkPath = track.artworkPath;
        entry.representativeTrackId = track.id;
      }
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "ja"));
  }, [tracks]);

  const handlePlayAlbum = async (album: AlbumInfo) => {
    const sorted = [...album.tracks].sort(
      (a, b) => (a.trackNumber ?? 99) - (b.trackNumber ?? 99)
    );
    const ids = sorted.map((t) => t.id);
    setQueue(ids, 0);
    await invokePlay(sorted[0]);
  };

  if (tracks.length === 0) {
    return (
      <div className={styles.empty}>
        <motion.img
          src={pieceImg}
          alt="piece"
          className={styles.emptyChara}
          animate={{ y: [0, -12, 0] }}
          transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
        />
        <p>ライブラリに曲を追加するとアルバムが表示されます ♪</p>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1 className={styles.title}>アルバム</h1>
        <span className={styles.count}>{albums.length}枚</span>
      </div>
      <div className={styles.grid}>
        {albums.map((album, i) => (
          <AlbumCard
            key={album.key}
            album={album}
            isPlaying={album.tracks.some((t) => t.id === currentTrack?.id)}
            onPlay={() => handlePlayAlbum(album)}
            animDelay={Math.min(i * 0.03, 0.5)}
          />
        ))}
      </div>
    </div>
  );
}

interface AlbumCardProps {
  album: AlbumInfo;
  isPlaying: boolean;
  onPlay: () => void;
  animDelay: number;
}

function AlbumCard({ album, isPlaying, onPlay, animDelay }: AlbumCardProps) {
  const [hovered, setHovered] = useState(false);
  const [artworkUrl, setArtworkUrl] = useState<string | null>(album.artwork ?? null);
  const [loading, setLoading] = useState(!album.artwork && !!album.artworkPath);

  useEffect(() => {
    if (artworkUrl || !album.artworkPath) return;

    // すでにストアに読み込まれているか確認
    const storeTrack = usePlayerStore.getState().tracks
      .find((t) => t.id === album.representativeTrackId);
    if (storeTrack?.artworkData) {
      setArtworkUrl(storeTrack.artworkData);
      setLoading(false);
      return;
    }

    setLoading(true);
    loadArtwork(album.artworkPath, album.representativeTrackId).then((data) => {
      if (data) setArtworkUrl(data);
      setLoading(false);
    });
  }, [album.key]);

  // ストア更新で反映
  const storeArtwork = usePlayerStore(
    (s) => s.tracks.find((t) => t.id === album.representativeTrackId)?.artworkData
  );
  useEffect(() => {
    if (storeArtwork && !artworkUrl) {
      setArtworkUrl(storeArtwork);
      setLoading(false);
    }
  }, [storeArtwork]);

  // アルバム名の頭文字（フォールバック用）
  const initial = album.name.charAt(0).toUpperCase();

  return (
    <motion.div
      className={`${styles.card} ${isPlaying ? styles.cardPlaying : ""}`}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: animDelay, type: "spring", stiffness: 200, damping: 22 }}
      onHoverStart={() => setHovered(true)}
      onHoverEnd={() => setHovered(false)}
      whileHover={{ y: -4, transition: { duration: 0.2 } }}
    >
      <div className={styles.artworkWrap} onDoubleClick={onPlay}>
        {loading ? (
          <div className={styles.skeleton} />
        ) : artworkUrl ? (
          <img src={artworkUrl} alt={album.name} className={styles.artwork} />
        ) : (
          <div className={styles.artworkFallback}>
            <span className={styles.fallbackInitial}>{initial}</span>
          </div>
        )}

        {/* 再生中ウェーブ */}
        {isPlaying && (
          <div className={styles.playingBadge}>
            {[0, 1, 2].map((i) => (
              <motion.span
                key={i}
                className={styles.playingBar}
                animate={{ scaleY: [0.3, 1, 0.3] }}
                transition={{ duration: 0.8, delay: i * 0.15, repeat: Infinity }}
              />
            ))}
          </div>
        )}

        <AnimatePresence>
          {hovered && (
            <motion.button
              className={styles.playOverlay}
              onClick={onPlay}
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.7 }}
              transition={{ duration: 0.15 }}
              whileTap={{ scale: 0.9 }}
            >
              <RiPlayFill />
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      <div className={styles.info}>
        <p className={`${styles.albumName} ${isPlaying ? styles.albumNamePlaying : ""}`}>
          {album.name}
        </p>
        <p className={styles.albumArtist}>{album.artist ?? "Unknown Artist"}</p>
        <p className={styles.trackCount}>{album.tracks.length}曲</p>
      </div>
    </motion.div>
  );
}
