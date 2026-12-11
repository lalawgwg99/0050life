import { ArrowRight } from "lucide-react";
import { ageAtMonth, birthSerial, monthAtAge, toSerial } from "../domain/time";
import { realValue } from "../domain/rates";
import type { PlanningInput, ProjectionResult } from "../domain/types";
import { summarizeResult } from "../engine/result-summary";
import { formatMoney } from "../lib/format";
import { isQuickInputComplete, quickWarnings, validateQuickInput, type QuickField, type QuickInput } from "../domain/quick-calc";
import { Field } from "./Field";
import { useLocale } from "../i18n";

interface QuickCalcProps {
  quick: QuickInput;
  onChange: (quick: QuickInput) => void;
  /** 以快算映射後的有效輸入算出的結果（App 層已算好，直接沿用） */
  result: ProjectionResult | null;
  calcError: string | null;
  onExpand: () => void;
}

export function QuickCalc({ quick, onChange, result, calcError, onExpand }: QuickCalcProps) {
  const { t } = useLocale();
  const q = t.quick;
  const u = t.common.units;
  const set = (patch: Partial<QuickInput>) => onChange({ ...quick, ...patch });
  const complete = isQuickInputComplete(quick);
  // 填錯要明確報錯，不默默改值（稽核 P1）
  const issues = validateQuickInput(quick);
  const errorFor = (field: QuickField): string | undefined => {
    const issue = issues.find((item) => item.field === field);
    return issue ? q.errors[issue.code] : undefined;
  };
  const warnings = quickWarnings(quick);

  let answer: {
    ok: boolean;
    parts: [string, string, string];
    sub: string;
    endAge: number;
    retireMoney: string;
  } | null = null;
  if (result) {
    const input: PlanningInput = result.input;
    const asOf = toSerial(input.asOf.year, input.asOf.month);
    const birth = birthSerial(input.profile.birthYearROC, input.profile.birthMonth);
    const retirementMonth = monthAtAge(birth, input.profile.retirementAge);
    const toToday = (amount: number, month: number) => realValue(amount, input.economy.inflationRate, month - asOf);
    const summary = summarizeResult(result);
    const retireMoney = formatMoney(toToday(result.projectedRetirementAssetsAtRetirement, retirementMonth));
    if (result.depletedMonth !== null) {
      const depletedAge = ageAtMonth(birth, result.depletedMonth);
      answer = {
        ok: false,
        parts: q.depletedParts(depletedAge.toFixed(0)),
        sub: q.depletedSub(retireMoney),
        endAge: depletedAge,
        retireMoney
      };
    } else {
      answer = {
        ok: true,
        parts: q.okParts(input.profile.longevityAge.toFixed(0)),
        sub: q.okSub(formatMoney(summary.surplus)),
        endAge: input.profile.longevityAge,
        retireMoney
      };
    }
  }

  const showAnswer = issues.length === 0 && !calcError ? answer : null;
  // 人生時間軸：存錢期（現在→退休）＋花錢期（退休→用完）＋不足段
  const saveYears = Math.max(0, quick.retirementAge - quick.currentAge);
  const spendYears = answer ? Math.max(0, answer.endAge - quick.retirementAge) : 0;
  const afterYears = answer && !answer.ok ? Math.max(2, (answer.endAge - quick.currentAge) * 0.04) : 0;
  const totalYears = Math.max(1, saveYears + spendYears + afterYears);
  const pct = (years: number) => `${(years / totalYears) * 100}%`;
  const ageTone = !answer ? "" : answer.ok || answer.endAge >= 85 ? " good" : answer.endAge < 80 ? " bad" : "";

  return (
    <div className="quick-calc">
      <div className="quick-intro">
        <span className="eyebrow">{q.eyebrow}</span>
        {showAnswer ? (
          <h2 className="quick-headline">
            {showAnswer.parts[0]}<b className={`quick-age${ageTone}`}>{showAnswer.parts[1]}</b>{showAnswer.parts[2]}
          </h2>
        ) : (
          <h2>{q.title}</h2>
        )}
        <p>{showAnswer ? showAnswer.sub : q.intro}</p>
      </div>

      {showAnswer && (
        <div className="quick-timeline" aria-hidden="true">
          <div className="quick-track">
            <div className="seg-save" style={{ width: pct(saveYears) }} />
            <div className="seg-spend" style={{ width: pct(spendYears) }} />
            {afterYears > 0 && <div className="seg-after" style={{ width: pct(afterYears) }} />}
          </div>
          <div className="quick-marks">
            <div style={{ width: pct(saveYears) }}>
              <b>{quick.currentAge} {u.age}</b>
              <span>{q.timelineNow}</span>
            </div>
            <div className="mark-retire" style={{ width: pct(spendYears + afterYears) }}>
              <b>{quick.retirementAge} {u.age}</b>
              <span>{q.timelineRetire(showAnswer.retireMoney)}</span>
            </div>
          </div>
          <div className="quick-legend">
            <span><i className="dot-save" />{q.legendSave(saveYears.toFixed(0))}</span>
            <span><i className="dot-spend" />{q.legendSpend(spendYears.toFixed(0))}</span>
            {!showAnswer.ok && <span><i className="dot-after" />{q.legendAfter(showAnswer.endAge.toFixed(0))}</span>}
          </div>
        </div>
      )}

      <div className="field-grid two">
        <Field label={q.currentAge} value={quick.currentAge} onChange={(v) => set({ currentAge: v })} suffix={u.age} min={18} max={100} step={1} hint={q.currentAgeHint} error={errorFor("currentAge")} />
        <Field label={q.retirementAge} value={quick.retirementAge} onChange={(v) => set({ retirementAge: v })} suffix={u.age} min={19} max={110} step={1} hint={q.retirementAgeHint} error={errorFor("retirementAge")} />
        <Field label={q.savings} value={quick.savings} onChange={(v) => set({ savings: v })} suffix={u.money} min={0} step={10000} hint={q.savingsHint} error={errorFor("savings")} />
        <Field label={q.monthlyInvestment} value={quick.monthlyInvestment} onChange={(v) => set({ monthlyInvestment: v })} suffix={`${u.money}/${u.month}`} min={0} step={1000} hint={q.monthlyInvestmentHint} error={errorFor("monthlyInvestment")} />
        <Field label={q.monthlySpending} value={quick.monthlySpending} onChange={(v) => set({ monthlySpending: v })} suffix={`${u.money}/${u.month}`} min={0} step={1000} hint={q.monthlySpendingHint} error={errorFor("monthlySpending")} />
        <Field label={q.returnRate} value={quick.returnRatePercent} onChange={(v) => set({ returnRatePercent: v })} suffix={u.percent} min={-20} max={30} step={0.5} hint={q.returnRateHint} error={errorFor("returnRatePercent")} />
      </div>
      {warnings.length > 0 && issues.length === 0 && (
        <p className="quick-warning" role="note">{warnings.map((code) => q.warnings[code]).join(" ")}</p>
      )}
      {issues.length > 0 ? (
        <p className="quick-hint quick-error" role="alert">{complete ? q.fixErrors : q.needAll}</p>
      ) : calcError ? (
        <p className="quick-hint" role="alert">{calcError}</p>
      ) : null}

      <button type="button" className="step-button primary quick-expand" onClick={onExpand}>
        {q.expand} <ArrowRight aria-hidden="true" />
      </button>
      <p className="quick-expand-note">{q.expandNote}</p>
      <p className="quick-footnote">{q.footnote}</p>
    </div>
  );
}
