import { useEffect, useRef } from "react";
import { usePlayerStore } from "../../stores/playerStore";
import { getFrequencyData } from "../../hooks/audioAnalyser";
import styles from "./Visualizer.module.css";

const BAR_COUNT = 48;

// 時間ベースのシミュレーション値を生成
function simulate(t: number, i: number, n: number): number {
  const norm = i / n;
  const f1 = 0.7 + norm * 2.8;
  const f2 = f1 * 1.63;
  const f3 = f1 * 0.41;
  const phase = i * 0.52;
  const raw =
    Math.sin(t * f1 + phase) * 0.38 +
    Math.sin(t * f2 + phase * 1.4) * 0.28 +
    Math.sin(t * f3 + phase * 0.7) * 0.18;
  // 低域を持ち上げ
  const shape = 1 - norm * 0.45;
  return Math.max(0, Math.min(1, (raw + 0.84) / 1.68)) * shape;
}

export function Visualizer() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const pausedAtRef = useRef<number | null>(null);
  const { isPlaying } = usePlayerStore();
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  useEffect(() => {
    if (!isPlaying) {
      pausedAtRef.current = performance.now();
    } else {
      pausedAtRef.current = null;
    }
  }, [isPlaying]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const dpr = devicePixelRatio;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    });
    ro.observe(canvas);

    const draw = () => {
      const ctx = canvas.getContext("2d");
      if (!ctx || canvas.width === 0) { rafRef.current = requestAnimationFrame(draw); return; }

      const W = canvas.width;
      const H = canvas.height;
      ctx.clearRect(0, 0, W, H);

      const t = performance.now() / 1000;
      const fftData = getFrequencyData(); // 取れれば使う

      // 停止中のフェードアウト係数
      let fadeOut = 1;
      if (pausedAtRef.current !== null) {
        const elapsed = (performance.now() - pausedAtRef.current) / 1000;
        fadeOut = Math.max(0, 1 - elapsed * 1.2);
      }

      const barW = Math.floor(W / BAR_COUNT) - 1;

      for (let i = 0; i < BAR_COUNT; i++) {
        let value: number;

        if (fftData && fftData.length > 0) {
          const bins = fftData.length;
          const logIdx = Math.floor(Math.pow(i / BAR_COUNT, 1.5) * bins);
          const raw = fftData[Math.min(logIdx, bins - 1)] / 255;
          // FFT データが得られたが値が低い場合はシミュレーションとブレンド
          const sim = simulate(t, i, BAR_COUNT);
          value = raw > 0.05 ? raw : sim * 0.6;
        } else {
          value = simulate(t, i, BAR_COUNT);
        }

        value *= fadeOut;

        const barH = Math.max(2, value * H);
        const x = i * (barW + 1);
        const y = H - barH;

        const alpha = 0.6 + value * 0.4;
        const grad = ctx.createLinearGradient(0, y, 0, H);
        grad.addColorStop(0, `rgba(255,120,190,${alpha * 0.9})`);
        grad.addColorStop(0.4, `rgba(233,30,140,${alpha})`);
        grad.addColorStop(1, `rgba(194,24,91,${alpha * 0.8})`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, [2, 2, 0, 0]);
        ctx.fill();
      }

      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return <canvas ref={canvasRef} className={styles.canvas} />;
}
