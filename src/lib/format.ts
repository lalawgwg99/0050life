import { fromSerial } from "../domain/time";

interface DisplaySettings {
  currency: string;
  locale: string;
}

let settings: DisplaySettings = { currency: "TWD", locale: "zh-TW" };

export function setDisplaySettings(next: Partial<DisplaySettings>) {
  settings = { ...settings, ...next };
}

export function getDisplaySettings(): DisplaySettings {
  return settings;
}

export const CURRENCIES = [
  { code: "TWD", label: "TWD 新台幣", labelEn: "TWD New Taiwan Dollar" },
  { code: "USD", label: "USD 美元", labelEn: "USD US Dollar" },
  { code: "EUR", label: "EUR 歐元", labelEn: "EUR Euro" },
  { code: "JPY", label: "JPY 日圓", labelEn: "JPY Japanese Yen" },
  { code: "GBP", label: "GBP 英鎊", labelEn: "GBP British Pound" },
  { code: "CNY", label: "CNY 人民幣", labelEn: "CNY Chinese Yuan" },
  { code: "HKD", label: "HKD 港幣", labelEn: "HKD Hong Kong Dollar" },
  { code: "SGD", label: "SGD 新加坡幣", labelEn: "SGD Singapore Dollar" },
  { code: "AUD", label: "AUD 澳幣", labelEn: "AUD Australian Dollar" }
];

// Intl 在 en-US 下會把 TWD 印成 "$"，跟 USD 分不出來（2026-11-30 回報）。
// 幣別符號自己對照表，不交給 Intl 決定。
const CURRENCY_SYMBOLS: Record<string, string> = {
  TWD: "NT$",
  USD: "US$",
  EUR: "€",
  JPY: "¥",
  GBP: "£",
  CNY: "CN¥",
  HKD: "HK$",
  SGD: "S$",
  AUD: "A$"
};

export function formatMoney(value: number, currency?: string): string {
  if (!Number.isFinite(value)) return "--";
  const code = currency ?? settings.currency;
  const symbol = CURRENCY_SYMBOLS[code] ?? `${code} `;
  const grouped = new Intl.NumberFormat(settings.locale === "en" ? "en-US" : "zh-TW", {
    maximumFractionDigits: 0
  }).format(Math.max(0, value));
  return `${symbol}${grouped}`;
}

export function formatCompactMoney(value: number): string {
  if (!Number.isFinite(value)) return "--";
  if (settings.locale !== "en" && (settings.currency === "TWD" || settings.currency === "CNY")) {
    if (Math.abs(value) >= 10_000_000) return `${(value / 10_000_000).toFixed(1)} 千萬`;
    if (Math.abs(value) >= 10_000) return `${Math.round(value / 10_000)} 萬`;
    return `${Math.round(value).toLocaleString("zh-TW")}`;
  }
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `${Math.round(value / 1_000)}K`;
  return `${Math.round(value).toLocaleString("en-US")}`;
}

export function formatPercent(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return "--";
  return `${(value * 100).toFixed(digits)}%`;
}

const MONTH_NAMES_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatMonth(serial: number): string {
  const { year, month } = fromSerial(serial);
  if (settings.locale === "en") return `${MONTH_NAMES_EN[month - 1]} ${year}`;
  return `${year} 年 ${month} 月`;
}
