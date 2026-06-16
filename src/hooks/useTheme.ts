import { useEffect } from "react";
import { usePlayerStore, type CustomTheme } from "../stores/playerStore";

const STYLE_ID = "kawaii-custom-theme";

export function applyTheme(theme: string, customThemes: CustomTheme[]) {
  // 以前のカスタム CSS を削除
  document.getElementById(STYLE_ID)?.remove();

  if (theme === "system") {
    const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    return;
  }

  const custom = customThemes.find((t) => t.id === theme);
  if (custom) {
    // ベーステーマを適用してから CSS 変数をオーバーライド
    document.documentElement.setAttribute("data-theme", custom.base);
    const css = Object.entries(custom.colors)
      .map(([k, v]) => `  --${k}: ${v};`)
      .join("\n");
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `:root {\n${css}\n}`;
    document.head.appendChild(style);
    return;
  }

  // ビルトイン dark / light
  document.documentElement.setAttribute("data-theme", theme);
}

export function useTheme() {
  const theme = usePlayerStore((s) => s.theme);
  const customThemes = usePlayerStore((s) => s.customThemes);

  useEffect(() => {
    applyTheme(theme, customThemes);

    if (theme === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      const handler = () => applyTheme("system", customThemes);
      mq.addEventListener("change", handler);
      return () => mq.removeEventListener("change", handler);
    }
  }, [theme, customThemes]);
}

/** カスタムテーマ JSON をバリデーションして読み込む */
export function parseCustomThemeJson(json: string): import("../stores/playerStore").CustomTheme {
  const data = JSON.parse(json);
  if (typeof data !== "object" || !data) throw new Error("無効な JSON です");
  if (typeof data.name !== "string" || !data.name) throw new Error('"name" が必要です');
  if (data.base !== "dark" && data.base !== "light") throw new Error('"base" は "dark" または "light" である必要があります');
  if (typeof data.colors !== "object" || !data.colors) throw new Error('"colors" が必要です');

  // 使用可能な CSS 変数キーのみ許可
  const ALLOWED_KEYS = new Set([
    "pink-primary", "pink-dark", "pink-light", "pink-pale",
    "pink-glow", "pink-glow-soft",
    "bg-base", "bg-surface", "bg-card", "bg-card-hover", "bg-elevated", "bg-overlay",
    "text-primary", "text-secondary", "text-muted", "text-accent",
    "border", "border-bright",
    "shadow-pink", "shadow-card", "shadow-glow",
    "radius-sm", "radius-md", "radius-lg", "radius-xl",
  ]);

  const colors: Record<string, string> = {};
  for (const [k, v] of Object.entries(data.colors)) {
    if (ALLOWED_KEYS.has(k) && typeof v === "string") {
      colors[k] = v;
    }
  }
  if (Object.keys(colors).length === 0) throw new Error('有効な "colors" エントリがありません');

  return {
    id: crypto.randomUUID(),
    name: data.name,
    author: typeof data.author === "string" ? data.author : undefined,
    base: data.base,
    colors,
  };
}
