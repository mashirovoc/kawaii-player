import { useEffect, useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import {
  RiFolderAddLine, RiDeleteBin6Line, RiRefreshLine,
  RiSunLine, RiMoonLine, RiCheckLine, RiFolderOpenLine,
  RiEqualizerLine, RiComputerLine, RiSmartphoneLine, RiUploadLine,
} from "react-icons/ri";
import { enable as autostartEnable, disable as autostartDisable, isEnabled as autostartIsEnabled } from "@tauri-apps/plugin-autostart";
import { open as openFilePicker } from "@tauri-apps/plugin-dialog";
import { parseCustomThemeJson } from "../../hooks/useTheme";
import type { CustomTheme } from "../../stores/playerStore";
import { usePlayerStore, type Theme } from "../../stores/playerStore";
import { loadLibrary } from "../../hooks/useAudioBridge";
import { addToast } from "../Toast/Toast";
import styles from "./Settings.module.css";

type Tab = "folders" | "theme" | "sound";

const EQ_FREQS = ["32Hz","64Hz","125Hz","250Hz","500Hz","1kHz","2kHz","4kHz","8kHz","16kHz"];
const EQ_PRESETS: Record<string, number[]> = {
  "フラット":      [0,0,0,0,0,0,0,0,0,0],
  "低音ブースト":  [8,7,5,3,1,0,0,0,0,0],
  "ロック":        [5,4,2,0,0,1,2,3,4,3],
  "ポップ":        [2,3,4,3,1,0,1,2,3,2],
  "クラシック":    [4,3,2,2,0,0,2,3,3,4],
  "ヴォーカル":    [0,0,1,3,4,4,3,1,0,0],
};

export function Settings() {
  const [tab, setTab] = useState<Tab>("folders");

  return (
    <div className={styles.settings}>
      <div className={styles.header}>
        <h1 className={styles.title}>設定</h1>
      </div>

      <div className={styles.tabs}>
        <TabBtn label="フォルダ管理" active={tab === "folders"} onClick={() => setTab("folders")} />
        <TabBtn label="テーマ" active={tab === "theme"} onClick={() => setTab("theme")} />
        <TabBtn label="サウンド" active={tab === "sound"} onClick={() => setTab("sound")} />
      </div>

      <div className={styles.content}>
        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            {tab === "folders" ? <FolderTab /> : tab === "theme" ? <ThemeTab /> : <SoundTab />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function TabBtn({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <motion.button
      className={`${styles.tab} ${active ? styles.tabActive : ""}`}
      onClick={onClick}
      whileTap={{ scale: 0.97 }}
    >
      {label}
      {active && (
        <motion.div className={styles.tabUnderline} layoutId="tabUnderline"
          transition={{ type: "spring", stiffness: 400, damping: 30 }}
        />
      )}
    </motion.button>
  );
}

function FolderTab() {
  const [folders, setFolders] = useState<string[]>([]);
  const [inputPath, setInputPath] = useState("");
  const [scanning, setScanning] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const fetchFolders = async () => {
    try {
      const list = await invoke<string[]>("get_watch_folders");
      setFolders(list);
    } catch {
      setFolders([]);
    }
  };

  useEffect(() => { fetchFolders(); }, []);

  const addFolder = async (path: string) => {
    const trimmed = path.trim();
    if (!trimmed) return;
    try {
      await invoke("add_watch_folder", { path: trimmed });
      setInputPath("");
      await fetchFolders();
      addToast({ message: `フォルダを追加しました ♪`, type: "success" });
    } catch (e) {
      addToast({ message: `エラー: ${e}`, type: "error" });
    }
  };

  const openFolderPicker = async () => {
    const selected = await openDialog({ directory: true, multiple: false });
    if (selected && typeof selected === "string") {
      await addFolder(selected);
    }
  };

  const removeFolder = async (path: string) => {
    try {
      await invoke("remove_watch_folder", { path });
      await fetchFolders();
      addToast({ message: `フォルダを削除しました`, type: "success" });
    } catch (e) {
      addToast({ message: `エラー: ${e}`, type: "error" });
    }
  };

  const scanAll = async () => {
    setScanning(true);
    try {
      const count = await invoke<number>("scan_all_folders");
      await loadLibrary();
      addToast({ message: `${count}曲を更新しました ♪`, type: "success" });
    } catch (e) {
      addToast({ message: `エラー: ${e}`, type: "error" });
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className={styles.folderTab}>
      <p className={styles.sectionLabel}>監視フォルダ</p>

      {/* path input */}
      <div className={styles.addRow}>
        <div className={styles.inputWrap}>
          <input
            ref={inputRef}
            type="text"
            className={styles.pathInput}
            placeholder="フォルダのパスを入力..."
            value={inputPath}
            onChange={(e) => setInputPath(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addFolder(inputPath)}
          />
        </div>
        <motion.button
          className={styles.addBtn}
          onClick={() => addFolder(inputPath)}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.95 }}
          title="パスを追加"
        >
          <RiFolderAddLine />
          <span>追加</span>
        </motion.button>
        <motion.button
          className={styles.addBtn}
          onClick={openFolderPicker}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.95 }}
          title="エクスプローラーで選択"
        >
          <RiFolderOpenLine />
          <span>選択</span>
        </motion.button>
      </div>

      {/* folder list */}
      <div className={styles.folderList}>
        <AnimatePresence>
          {folders.length === 0 ? (
            <motion.p
              key="empty"
              className={styles.emptyHint}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              フォルダが追加されていません
            </motion.p>
          ) : (
            folders.map((folder) => (
              <motion.div
                key={folder}
                className={styles.folderRow}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12, height: 0 }}
                transition={{ type: "spring", stiffness: 300, damping: 25 }}
              >
                <span className={styles.folderPath}>{folder}</span>
                <motion.button
                  className={styles.removeBtn}
                  onClick={() => removeFolder(folder)}
                  whileHover={{ scale: 1.15 }}
                  whileTap={{ scale: 0.85 }}
                  title="削除"
                >
                  <RiDeleteBin6Line />
                </motion.button>
              </motion.div>
            ))
          )}
        </AnimatePresence>
      </div>

      <motion.button
        className={`${styles.scanBtn} ${scanning ? styles.scanBtnActive : ""}`}
        onClick={scanAll}
        disabled={scanning || folders.length === 0}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.97 }}
        animate={scanning ? { opacity: [1, 0.6, 1] } : {}}
        transition={scanning ? { duration: 1, repeat: Infinity } : {}}
      >
        <RiRefreshLine className={scanning ? styles.spinIcon : ""} />
        <span>{scanning ? "スキャン中..." : "変更をスキャン"}</span>
      </motion.button>
    </div>
  );
}

function SoundTab() {
  return (
    <div className={styles.soundTab}>
      <EqSection />
      <div className={styles.soundDivider} />
      <CompressorSection />
      <div className={styles.soundDivider} />
      <CrossfadeSection />
    </div>
  );
}

function EqSection() {
  const [gains, setGains] = useState<number[]>(() => {
    try { return JSON.parse(localStorage.getItem("kawaii-eq-gains") ?? "null") ?? new Array(10).fill(0); }
    catch { return new Array(10).fill(0); }
  });
  const [enabled, setEnabled] = useState(() => localStorage.getItem("kawaii-eq-enabled") !== "false");
  const [activePreset, setActivePreset] = useState<string | null>("フラット");
  const applyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sendEq = useCallback((g: number[], en: boolean) => {
    if (applyTimer.current) clearTimeout(applyTimer.current);
    applyTimer.current = setTimeout(() => {
      invoke("set_eq_bands", { gainsDb: g, enabled: en }).catch(() => {});
    }, 40);
  }, []);

  const updateGain = (i: number, v: number) => {
    const next = gains.map((g, idx) => idx === i ? v : g);
    setGains(next);
    setActivePreset(null);
    localStorage.setItem("kawaii-eq-gains", JSON.stringify(next));
    sendEq(next, enabled);
  };

  const applyPreset = (name: string) => {
    const next = EQ_PRESETS[name];
    setGains(next);
    setActivePreset(name);
    localStorage.setItem("kawaii-eq-gains", JSON.stringify(next));
    sendEq(next, enabled);
  };

  const toggleEnabled = () => {
    const next = !enabled;
    setEnabled(next);
    localStorage.setItem("kawaii-eq-enabled", String(next));
    sendEq(gains, next);
  };

  useEffect(() => {
    sendEq(gains, enabled);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={styles.eqTab}>
      <div className={styles.eqHeader}>
        <p className={styles.sectionLabel}>10バンド イコライザー</p>
        <button
          className={`${styles.eqToggle} ${enabled ? styles.eqToggleOn : ""}`}
          onClick={toggleEnabled}
        >
          <RiEqualizerLine />
          <span>{enabled ? "ON" : "OFF"}</span>
        </button>
      </div>

      <div className={`${styles.eqSliders} ${!enabled ? styles.eqDisabled : ""}`}>
        {gains.map((g, i) => (
          <div key={i} className={styles.eqBand}>
            <span className={styles.eqDb}>{g > 0 ? `+${g}` : g}</span>
            <div className={styles.eqSliderWrap}>
              <input
                type="range"
                className={styles.eqSlider}
                min={-12} max={12} step={0.5}
                value={g}
                disabled={!enabled}
                onChange={(e) => updateGain(i, parseFloat(e.target.value))}
                style={{ "--gain-pct": `${((g + 12) / 24) * 100}%` } as React.CSSProperties}
              />
            </div>
            <span className={styles.eqFreq}>{EQ_FREQS[i]}</span>
          </div>
        ))}
      </div>

      <div className={styles.eqPresets}>
        {Object.keys(EQ_PRESETS).map((name) => (
          <button
            key={name}
            className={`${styles.presetBtn} ${activePreset === name ? styles.presetBtnActive : ""}`}
            onClick={() => applyPreset(name)}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

interface CompressorParams {
  enabled: boolean;
  thresholdDb: number;
  ratio: number;
  attackMs: number;
  releaseMs: number;
  makeupDb: number;
}

function loadCompressor(): CompressorParams {
  try {
    return JSON.parse(localStorage.getItem("kawaii-compressor") ?? "null") ?? {
      enabled: false, thresholdDb: -18, ratio: 4, attackMs: 10, releaseMs: 100, makeupDb: 0,
    };
  } catch {
    return { enabled: false, thresholdDb: -18, ratio: 4, attackMs: 10, releaseMs: 100, makeupDb: 0 };
  }
}

function CompressorSection() {
  const [params, setParams] = useState<CompressorParams>(loadCompressor);
  const sendTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const send = useCallback((p: CompressorParams) => {
    if (sendTimer.current) clearTimeout(sendTimer.current);
    sendTimer.current = setTimeout(() => {
      invoke("set_compressor", {
        enabled: p.enabled,
        thresholdDb: p.thresholdDb,
        ratio: p.ratio,
        attackMs: p.attackMs,
        releaseMs: p.releaseMs,
        makeupDb: p.makeupDb,
      }).catch(() => {});
    }, 40);
  }, []);

  const update = (patch: Partial<CompressorParams>) => {
    const next = { ...params, ...patch };
    setParams(next);
    localStorage.setItem("kawaii-compressor", JSON.stringify(next));
    send(next);
  };

  useEffect(() => { send(params); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const rows: { label: string; key: keyof Omit<CompressorParams, "enabled">; min: number; max: number; step: number; unit: string }[] = [
    { label: "スレッショルド", key: "thresholdDb", min: -60, max: 0,   step: 0.5, unit: "dB" },
    { label: "レシオ",        key: "ratio",       min: 1,   max: 20,  step: 0.1, unit: ":1" },
    { label: "アタック",      key: "attackMs",    min: 0.1, max: 200, step: 0.1, unit: "ms" },
    { label: "リリース",      key: "releaseMs",   min: 10,  max: 2000,step: 1,   unit: "ms" },
    { label: "メイクアップ",  key: "makeupDb",    min: -12, max: 12,  step: 0.5, unit: "dB" },
  ];

  return (
    <div className={styles.soundSection}>
      <div className={styles.soundSectionHeader}>
        <p className={styles.sectionLabel}>コンプレッサー</p>
        <button
          className={`${styles.eqToggle} ${params.enabled ? styles.eqToggleOn : ""}`}
          onClick={() => update({ enabled: !params.enabled })}
        >
          <span>{params.enabled ? "ON" : "OFF"}</span>
        </button>
      </div>
      <div className={`${styles.paramRows} ${!params.enabled ? styles.eqDisabled : ""}`}>
        {rows.map(({ label, key, min, max, step, unit }) => {
          const val = params[key] as number;
          return (
            <div key={key} className={styles.paramRow}>
              <span className={styles.paramLabel}>{label}</span>
              <input
                type="range"
                className={styles.paramSlider}
                min={min} max={max} step={step}
                value={val}
                disabled={!params.enabled}
                onChange={(e) => update({ [key]: parseFloat(e.target.value) } as Partial<CompressorParams>)}
              />
              <span className={styles.paramValue}>{val.toFixed(key === "ratio" ? 1 : 0)}{unit}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CrossfadeSection() {
  const [secs, setSecs] = useState<number>(() => {
    const v = parseFloat(localStorage.getItem("kawaii-crossfade-secs") ?? "0");
    return isNaN(v) ? 0 : v;
  });
  const sendTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const update = (v: number) => {
    setSecs(v);
    localStorage.setItem("kawaii-crossfade-secs", String(v));
    if (sendTimer.current) clearTimeout(sendTimer.current);
    sendTimer.current = setTimeout(() => {
      invoke("set_crossfade_secs", { secs: v }).catch(() => {});
    }, 80);
  };

  useEffect(() => {
    invoke("set_crossfade_secs", { secs }).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={styles.soundSection}>
      <div className={styles.soundSectionHeader}>
        <p className={styles.sectionLabel}>クロスフェード</p>
        <span className={styles.paramValue}>{secs === 0 ? "OFF" : `${secs.toFixed(1)}秒`}</span>
      </div>
      <div className={styles.paramRows}>
        <div className={styles.paramRow}>
          <span className={styles.paramLabel}>フェード時間</span>
          <input
            type="range"
            className={styles.paramSlider}
            min={0} max={12} step={0.5}
            value={secs}
            onChange={(e) => update(parseFloat(e.target.value))}
          />
          <span className={styles.paramValue}>{secs === 0 ? "OFF" : `${secs}s`}</span>
        </div>
      </div>
      <p className={styles.paramHint}>0 にするとクロスフェードは無効になります</p>
    </div>
  );
}

const THEMES: { value: Theme; label: string; icon: React.ReactNode; desc: string }[] = [
  { value: "dark",   label: "ダーク",   icon: <RiMoonLine />,       desc: "深夜のピンクグロー" },
  { value: "light",  label: "ライト",   icon: <RiSunLine />,        desc: "パステルピンクの昼" },
  { value: "system", label: "システム", icon: <RiSmartphoneLine />, desc: "OS の設定に従う"    },
];

function ThemeTab() {
  const { theme, setTheme, customThemes, addCustomTheme, removeCustomTheme,
          showVisualizer, setShowVisualizer,
          showDiscordActivity, setShowDiscordActivity } = usePlayerStore();
  const [autostart, setAutostart] = useState<boolean>(false);

  useEffect(() => {
    autostartIsEnabled().then(setAutostart).catch(() => {});
  }, []);

  const toggleAutostart = async () => {
    try {
      if (autostart) {
        await autostartDisable();
        setAutostart(false);
        addToast({ message: "スタートアップから削除しました", type: "success" });
      } else {
        await autostartEnable();
        setAutostart(true);
        addToast({ message: "スタートアップに登録しました ♪", type: "success" });
      }
    } catch (e) {
      addToast({ message: `エラー: ${e}`, type: "error" });
    }
  };

  const importThemeJson = async () => {
    try {
      const path = await openFilePicker({
        multiple: false,
        filters: [{ name: "テーマ JSON", extensions: ["json"] }],
      });
      if (!path || typeof path !== "string") return;
      const { readTextFile } = await import("@tauri-apps/plugin-fs");
      const text = await readTextFile(path);
      const parsed = parseCustomThemeJson(text);
      addCustomTheme(parsed);
      setTheme(parsed.id);
      addToast({ message: `テーマ「${parsed.name}」を読み込みました ♪`, type: "success" });
    } catch (e) {
      addToast({ message: `読み込み失敗: ${e}`, type: "error" });
    }
  };

  const deleteCustomTheme = (t: CustomTheme) => {
    removeCustomTheme(t.id);
    addToast({ message: `テーマ「${t.name}」を削除しました`, type: "success" });
  };

  return (
    <div className={styles.themeTab}>
      {/* ── ビルトインテーマ ── */}
      <p className={styles.sectionLabel}>ビルトインテーマ</p>
      <div className={styles.themeGrid}>
        {THEMES.map((t) => (
          <motion.button
            key={t.value}
            className={`${styles.themeCard} ${theme === t.value ? styles.themeCardActive : ""}`}
            onClick={() => setTheme(t.value)}
            whileHover={{ y: -3 }}
            whileTap={{ scale: 0.97 }}
            transition={{ type: "spring", stiffness: 300, damping: 20 }}
          >
            <span className={styles.themeIcon}>{t.icon}</span>
            <span className={styles.themeLabel}>{t.label}</span>
            {theme === t.value && (
              <motion.span className={styles.themeCheck} initial={{ scale: 0 }} animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 400, damping: 20 }}>
                <RiCheckLine />
              </motion.span>
            )}
          </motion.button>
        ))}
      </div>

      {/* ── カスタムテーマ ── */}
      <div className={styles.customThemeHeader}>
        <p className={styles.sectionLabel}>カスタムテーマ</p>
        <motion.button className={styles.importBtn} onClick={importThemeJson}
          whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }}>
          <RiUploadLine />
          <span>JSON を読み込む</span>
        </motion.button>
      </div>

      {customThemes.length === 0 ? (
        <p className={styles.emptyHint}>JSON ファイルを読み込んでカスタムテーマを追加できます</p>
      ) : (
        <div className={styles.customThemeList}>
          <AnimatePresence>
            {customThemes.map((t) => (
              <motion.div key={t.id} className={`${styles.customThemeRow} ${theme === t.id ? styles.customThemeRowActive : ""}`}
                initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10, height: 0 }}>
                <button className={styles.customThemeSelect} onClick={() => setTheme(t.id)}>
                  <span className={styles.customThemeDot} style={{ background: t.colors["pink-primary"] ?? "var(--pink-primary)" }} />
                  <span className={styles.customThemeName}>{t.name}</span>
                  {t.author && <span className={styles.customThemeAuthor}>by {t.author}</span>}
                  <span className={styles.customThemeBase}>{t.base}</span>
                </button>
                {theme === t.id && <RiCheckLine className={styles.customThemeCheck} />}
                <button className={styles.customThemeDelete} onClick={() => deleteCustomTheme(t)} title="削除">
                  <RiDeleteBin6Line />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* ── ビジュアライザー ── */}
      <div className={styles.startupRow}>
        <p className={styles.sectionLabel}>ビジュアライザー</p>
        <label className={styles.toggle}>
          <input
            type="checkbox"
            checked={showVisualizer}
            onChange={(e) => setShowVisualizer(e.target.checked)}
          />
          <span className={styles.toggleTrack}><span className={styles.toggleThumb} /></span>
        </label>
        <span className={styles.startupHint}>ウェーブリングを表示</span>
      </div>

      {/* ── Discord アクティビティ ── */}
      <div className={styles.startupRow}>
        <p className={styles.sectionLabel}>Discord アクティビティ</p>
        <label className={styles.toggle}>
          <input
            type="checkbox"
            checked={showDiscordActivity}
            onChange={(e) => setShowDiscordActivity(e.target.checked)}
          />
          <span className={styles.toggleTrack}><span className={styles.toggleThumb} /></span>
        </label>
        <span className={styles.startupHint}>再生中の曲をDiscordのステータスに表示</span>
      </div>

      {/* ── スタートアップ ── */}
      <div className={styles.startupRow}>
        <p className={styles.sectionLabel}>スタートアップ</p>
        <button className={`${styles.eqToggle} ${autostart ? styles.eqToggleOn : ""}`} onClick={toggleAutostart}>
          <RiComputerLine />
          <span>{autostart ? "登録済み" : "未登録"}</span>
        </button>
        <span className={styles.startupHint}>Windows 起動時に自動で開く</span>
      </div>
    </div>
  );
}
