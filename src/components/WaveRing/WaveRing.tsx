import { useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import { motion } from "framer-motion";
import { usePlayerStore } from "../../stores/playerStore";
import logoUrl from "../../assets/chara/chibi.png";
import styles from "./WaveRing.module.css";

const BAR_COUNT = 80;
const N_BANDS = 32;
const TWO_PI = Math.PI * 2;

const fallbackImg = new Image();
fallbackImg.src = logoUrl;

interface WaveRingProps {
  variant?: "float" | "embed";
}

export function WaveRing({ variant = "float" }: WaveRingProps) {
  const { isPlaying, currentTrack, externalFile, showVisualizer } = usePlayerStore();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const rawBandsRef = useRef<number[]>(new Array(N_BANDS).fill(0));
  const smoothRef = useRef<number[]>(new Array(N_BANDS).fill(0));
  const artImgRef = useRef<HTMLImageElement | null>(null);
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  // FFT events
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen<number[]>("player:fft", (e) => {
      rawBandsRef.current = e.payload;
    }).then((fn) => { unlisten = fn; });
    return () => { unlisten?.(); };
  }, []);

  // Artwork image — track or external file
  const artworkData = currentTrack?.artworkData ?? externalFile?.artworkData;
  useEffect(() => {
    if (!artworkData) { artImgRef.current = null; return; }
    const img = new Image();
    img.onload = () => { artImgRef.current = img; };
    img.src = artworkData;
  }, [artworkData]);

  // Canvas RAF loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const size = variant === "embed" ? 640 : 160;
    const dpr = devicePixelRatio;
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    const draw = () => {
      const ctx = canvas.getContext("2d");
      if (!ctx) { rafRef.current = requestAnimationFrame(draw); return; }

      const W = canvas.width;
      const H = canvas.height;
      const cx = W / 2;
      const cy = H / 2;
      const radius = W * 0.28;
      const maxBarH = variant === "embed" ? W * 0.14 : W * 0.22;

      const raw = rawBandsRef.current;
      const smooth = smoothRef.current;
      const alpha = isPlayingRef.current ? 0.35 : 0.06;
      for (let i = 0; i < N_BANDS; i++) {
        const target = isPlayingRef.current ? (raw[i] ?? 0) : 0;
        smooth[i] = smooth[i] * (1 - alpha) + target * alpha;
      }

      ctx.clearRect(0, 0, W, H);

      let bassEnergy = 0;
      for (let i = 0; i < 4; i++) bassEnergy += smooth[i];
      bassEnergy /= 4;

      const pulse = radius + bassEnergy * W * 0.07;

      // Outer glow
      const glow = ctx.createRadialGradient(cx, cy, pulse * 0.5, cx, cy, pulse * 1.6);
      glow.addColorStop(0, `rgba(233,30,140,${0.15 + bassEnergy * 0.22})`);
      glow.addColorStop(1, "rgba(233,30,140,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, pulse * 1.6, 0, TWO_PI);
      ctx.fill();

      // Center artwork or fallback
      const artwork = artImgRef.current ?? (fallbackImg.complete ? fallbackImg : null);
      if (artwork) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, pulse, 0, TWO_PI);
        ctx.clip();
        const d = pulse * 2;
        ctx.drawImage(artwork, cx - pulse, cy - pulse, d, d);
        ctx.restore();

        const overlay = ctx.createRadialGradient(cx, cy, pulse * 0.25, cx, cy, pulse);
        overlay.addColorStop(0, `rgba(20,8,18,${0.5 + bassEnergy * 0.1})`);
        overlay.addColorStop(0.7, "rgba(20,8,18,0.3)");
        overlay.addColorStop(1, `rgba(233,30,140,${0.25 + bassEnergy * 0.3})`);
        ctx.fillStyle = overlay;
        ctx.beginPath();
        ctx.arc(cx, cy, pulse, 0, TWO_PI);
        ctx.fill();
      } else {
        const centerGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, pulse);
        centerGrad.addColorStop(0, `rgba(45,18,38,${0.92 + bassEnergy * 0.08})`);
        centerGrad.addColorStop(0.75, "rgba(28,11,24,0.96)");
        centerGrad.addColorStop(1, `rgba(233,30,140,${0.28 + bassEnergy * 0.32})`);
        ctx.fillStyle = centerGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, pulse, 0, TWO_PI);
        ctx.fill();
      }

      // Radial bars
      const lineW = Math.max(1.5, (TWO_PI * pulse) / BAR_COUNT - 1.5);
      for (let i = 0; i < BAR_COUNT; i++) {
        const angle = (i / BAR_COUNT) * TWO_PI - Math.PI / 2;
        const bandPos = (i / BAR_COUNT) * N_BANDS;
        const bLo = Math.floor(bandPos) % N_BANDS;
        const bHi = (bLo + 1) % N_BANDS;
        const t = bandPos - Math.floor(bandPos);
        const value = smooth[bLo] * (1 - t) + smooth[bHi] * t;

        const barH = value * maxBarH + 1;
        const x1 = cx + Math.cos(angle) * (pulse + 2);
        const y1 = cy + Math.sin(angle) * (pulse + 2);
        const x2 = cx + Math.cos(angle) * (pulse + 2 + barH);
        const y2 = cy + Math.sin(angle) * (pulse + 2 + barH);

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineWidth = lineW;
        ctx.lineCap = "round";

        const a = 0.5 + value * 0.5;
        const frac = bLo / N_BANDS;
        const r = Math.floor(210 + frac * 45);
        const g = Math.floor(30 + frac * 100 + value * 40);
        const b = Math.floor(120 + frac * 90 + value * 30);
        ctx.strokeStyle = `rgba(${r},${g},${b},${a})`;
        ctx.stroke();
      }

      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafRef.current);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant]);

  // Float variant: visible when there's something playing
  if (variant === "float") {
    const visible = showVisualizer && (!!currentTrack || !!externalFile);
    return (
      <motion.div
        className={styles.wrap}
        animate={{ opacity: visible ? 1 : 0, scale: visible ? 1 : 0.6 }}
        transition={{ type: "spring", stiffness: 280, damping: 22 }}
      >
        <canvas ref={canvasRef} className={styles.canvas} />
      </motion.div>
    );
  }

  // Embed variant: caller controls visibility, always renders
  return (
    <div className={styles.wrapEmbed}>
      <canvas ref={canvasRef} className={styles.canvasEmbed} />
    </div>
  );
}
