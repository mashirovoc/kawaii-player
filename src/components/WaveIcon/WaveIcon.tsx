import { motion } from "framer-motion";
import styles from "./WaveIcon.module.css";

export function WaveIcon() {
  return (
    <div className={styles.wave}>
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className={styles.bar}
          animate={{ scaleY: [0.3, 1, 0.3] }}
          transition={{ duration: 0.8, delay: i * 0.15, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
    </div>
  );
}
