import { useState } from "react";
import type { ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { useLocale } from "../i18n";

interface FieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  suffix?: string;
  min?: number;
  max?: number;
  step?: number;
  hint?: ReactNode;
  /** 驗證錯誤訊息（顯示在欄位下方並標紅）；未傳時欄位自己偵測非數字輸入 */
  error?: string;
}

function roundToStep(value: number, step: number): number {
  if (!Number.isFinite(value)) return value;
  const decimals = step < 1 ? Math.max(0, Math.ceil(-Math.log10(step))) : 0;
  const rounded = Math.round(value / step) * step;
  return Number(rounded.toFixed(decimals));
}

export function Field({ label, value, onChange, suffix, min, max, step = 1, hint, error }: FieldProps) {
  const { t, locale } = useLocale();
  const decimals = step < 1 ? Math.max(0, Math.ceil(-Math.log10(step))) : 0;
  const formatDisplay = (next: number): string => {
    if (!Number.isFinite(next)) return "";
    return new Intl.NumberFormat(locale === "en" ? "en-US" : "zh-TW", {
      maximumFractionDigits: decimals
    }).format(next);
  };
  // 數字欄位平時顯示千分位（80,000），聚焦輸入時才顯示原始數字，
  // 避免邊打邊格式化造成游標跳動。type="number" 永遠不顯示千分位，
  // 是英文版 Current savings 只看到 80000 的原因。
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const clamp = (next: number): number => {
    let result = next;
    if (min !== undefined) result = Math.max(min, result);
    if (max !== undefined) result = Math.min(max, result);
    return result;
  };
  const nudge = (direction: 1 | -1) => {
    const base = Number.isFinite(value) ? value : (min ?? 0);
    onChange(clamp(roundToStep(base + direction * step, step)));
  };
  // 打了字母等非數字字元時直接講明，不可以默默清空讓使用者猜（稽核問題 3）
  const hasInvalidChars = editing && /[^\d.,，\s-]/.test(draft);
  const shownError = error ?? (hasInvalidChars ? t.common.invalidNumber : undefined);
  return (
    <label className={`field${shownError ? " field-error" : ""}`}>
      <span className="field-label">{label}</span>
      <span className="field-control has-stepper">
        <button type="button" className="stepper-button" onClick={(event) => { event.preventDefault(); nudge(-1); }} aria-label={t.common.stepDown(label)} tabIndex={-1}><Minus aria-hidden="true" /></button>
        <input
          type="text"
          inputMode={step < 1 ? "decimal" : "numeric"}
          value={editing ? draft : formatDisplay(value)}
          onFocus={() => {
            setDraft(Number.isFinite(value) ? String(value) : "");
            setEditing(true);
          }}
          onBlur={() => setEditing(false)}
          onChange={(event) => {
            const raw = event.target.value;
            setDraft(raw);
            const stripped = raw.replace(/[,，\s]/g, "");
            onChange(stripped === "" || stripped === "-" || stripped === "." || stripped === "-." ? Number.NaN : Number(stripped));
          }}
        />
        <button type="button" className="stepper-button" onClick={(event) => { event.preventDefault(); nudge(1); }} aria-label={t.common.stepUp(label)} tabIndex={-1}><Plus aria-hidden="true" /></button>
        {suffix && <span className="field-suffix">{suffix}</span>}
      </span>
      {shownError
        ? <span className="field-error-text" role="alert">{shownError}</span>
        : hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}
