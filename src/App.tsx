import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import "./styles/global.css";
import { Layout } from "./components/Layout/Layout";
import { useAudioBridge, loadLibrary, loadPlaylists } from "./hooks/useAudioBridge";
import { useTheme } from "./hooks/useTheme";
import mainImg from "./assets/chara/main.png";

// ─────────────────────────────────────────────
// Splash screen (main.png + loading dots)
// ─────────────────────────────────────────────
function SplashScreen({ visible }: { visible: boolean }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            background: "var(--bg-base)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "28px",
            pointerEvents: "all",
          }}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
        >
          <motion.img
            src={mainImg}
            alt="kawaii player"
            style={{
              width: "min(55vw, 280px)",
              height: "auto",
              objectFit: "contain",
              filter: "drop-shadow(0 0 40px rgba(233,30,140,0.45))",
            }}
            initial={{ opacity: 0, scale: 0.88, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          />

          {/* ローディングドット */}
          <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
            {[0, 1, 2].map((i) => (
              <motion.span
                key={i}
                style={{
                  display: "block",
                  width: "7px",
                  height: "7px",
                  borderRadius: "50%",
                  background: "var(--pink-primary)",
                  boxShadow: "0 0 8px var(--pink-glow)",
                }}
                animate={{ opacity: [0.25, 1, 0.25], scale: [0.7, 1.3, 0.7] }}
                transition={{ duration: 1, delay: i * 0.2, repeat: Infinity, ease: "easeInOut" }}
              />
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ─────────────────────────────────────────────
// Main app
// ─────────────────────────────────────────────
function AppInner() {
  useAudioBridge();
  useTheme();
  const [splashVisible, setSplashVisible] = useState(true);

  useEffect(() => {
    const minDelay = new Promise<void>((r) => setTimeout(r, 2000));
    Promise.all([loadLibrary(), loadPlaylists(), minDelay]).then(() => {
      setSplashVisible(false);
    });
  }, []);

  return (
    <>
      <Layout />
      <SplashScreen visible={splashVisible} />
    </>
  );
}

export default function App() {
  return <AppInner />;
}
