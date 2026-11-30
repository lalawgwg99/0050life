export type Locale = "zh-TW" | "en";

export const LOCALES: Array<{ code: Locale; label: string; shortLabel: string }> = [
  { code: "zh-TW", label: "繁體中文", shortLabel: "中文" },
  { code: "en", label: "English", shortLabel: "EN" }
];

export const LOCALE_STORAGE_KEY = "0050life-locale";

export function detectLocale(): Locale {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === "en" || saved === "zh-TW") return saved;
  } catch {
    // ignore storage errors
  }
  // 台灣工具：首次造訪一律繁中，不跟瀏覽器語言走。
  // 瀏覽器語言是 en 的訪客第一次也會看到英文，是 2026-11-30 回報的錯誤。
  // 想看英文的人自己切一次，選擇會存起來。
  return "zh-TW";
}
