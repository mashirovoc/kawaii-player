import { AnimatePresence, motion } from "framer-motion";
import { usePlayerStore, type CharaState } from "../../stores/playerStore";
import mainImg from "../../assets/chara/main.png";
import musicImg from "../../assets/chara/music.png";
import sleepImg from "../../assets/chara/sleep.png";
import pieceImg from "../../assets/chara/piece.png";
import styles from "./Chara.module.css";

const CHARA_IMAGES: Record<CharaState, string> = {
  main: mainImg,
  music: musicImg,
  sleep: sleepImg,
  piece: pieceImg,
};

interface CharaProps {
  variant?: "sidebar" | "overlay";
}

export function Chara({ variant = "sidebar" }: CharaProps) {
  const charaState = usePlayerStore((s) => s.charaState);
  const isSleeping = usePlayerStore((s) => s.isSleeping);

  const state = isSleeping ? "sleep" : charaState;
  const src = CHARA_IMAGES[state];

  return (
    <div className={`${styles.wrap} ${styles[variant]}`}>
      <AnimatePresence mode="wait">
        <motion.img
          key={state}
          src={src}
          alt={state}
          className={`${styles.img} ${styles[`img_${state}`]}`}
          initial={{ opacity: 0, scale: 0.92, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: -8 }}
          transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
          draggable={false}
        />
      </AnimatePresence>

      {/* 再生中の音符パーティクル */}
      {state === "music" && (
        <div className={styles.particles}>
          {["♪", "♫", "♬", "♩"].map((note, i) => (
            <motion.span
              key={i}
              className={styles.note}
              initial={{ opacity: 0, y: 0, x: 0 }}
              animate={{
                opacity: [0, 1, 0],
                y: [-10, -50 - i * 10],
                x: [0, (i % 2 === 0 ? 1 : -1) * (10 + i * 5)],
              }}
              transition={{
                duration: 2,
                delay: i * 0.5,
                repeat: Infinity,
                ease: "easeOut",
              }}
            >
              {note}
            </motion.span>
          ))}
        </div>
      )}

      {/* スリープ中のZZZ */}
      {state === "sleep" && (
        <div className={styles.zzzWrap}>
          {["z", "Z", "Z"].map((z, i) => (
            <motion.span
              key={i}
              className={styles.zzz}
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{
                opacity: [0, 1, 0],
                y: [-5, -30 - i * 12],
                scale: [0.6, 1 + i * 0.15],
              }}
              transition={{
                duration: 2.5,
                delay: i * 0.7,
                repeat: Infinity,
                ease: "easeOut",
              }}
            >
              {z}
            </motion.span>
          ))}
        </div>
      )}
    </div>
  );
}
