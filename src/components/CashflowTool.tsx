import { useMemo, useState } from "react";
import type { PlanningInput } from "../domain/types";
import { projectPlan } from "../engine/project";
import { formatMoney } from "../lib/format";
import { effectiveMonthlyRate, growthFactor, netAnnualReturn, realValue } from "../domain/rates";
import { birthSerial, monthAtAge, toSerial } from "../domain/time";
import { useLocale } from "../i18n";
import { Field } from "./Field";

export function CashflowTool({ input }: { input: PlanningInput }) {
  const { t } = useLocale();
  const projection = useMemo(() => {
    try {
      return { result: projectPlan(input, undefined, t.project.warnings, t.project.solveError) };
    } catch (error) {
      return { error: error instanceof Error ? error.message : t.app.calcError };
    }
  }, [input, t]);

  const asOf = toSerial(input.asOf.year, input.asOf.month);
  const retirementMonth = monthAtAge(birthSerial(input.profile.birthYearROC, input.profile.birthMonth), input.profile.retirementAge);
  const defaultAssetsToday = projection.result
    ? Math.round(realValue(projection.result.projectedRetirementAssetsAtRetirement, input.economy.inflationRate, retirementMonth - asOf))
    : 0;
  // 預設每月領取 = 退休規劃頁算出的「每月由資產支付」，不要帶 0 讓資產一路長大誤導人（稽核問題 14）
  const firstRecord = projection.result?.records[0];
  const defaultWithdrawalToday = firstRecord
    ? Math.max(0, Math.round(realValue(
      firstRecord.expenseNominal - Math.max(0,
        (projection.result!.laborInsurance.eligibleForAnnuity ? firstRecord.laborInsuranceNominal : 0)
        + (projection.result!.nationalPension.enabled ? firstRecord.nationalPensionNominal : 0)
        + (input.laborPension.mode === "monthly" ? firstRecord.laborPensionNominal : 0)
        + (input.partTime.enabled ? firstRecord.partTimeNominal : 0)
        - firstRecord.taxNominal),
      input.economy.inflationRate, firstRecord.month - asOf)))
    : 0;

  const [assets, setAssets] = useState<number>(defaultAssetsToday);
  const [monthlyWithdrawal, setMonthlyWithdrawal] = useState<number>(defaultWithdrawalToday);

  if (!projection.result) {
    return (
      <main className="standalone-tool">
        <header><span className="eyebrow">{t.cashflow.eyebrow}</span><h1>{t.cashflow.title}</h1><p>{t.cashflow.intro}</p></header>
        <section className="tool-notice" role="alert"><strong>{t.empty.needInputsTitle}</strong><span>{projection.error}</span></section>
      </main>
    );
  }

  const { result } = projection;
  const assetValue = Number.isFinite(assets) ? Math.max(0, assets) : 0;
  const withdrawalValue = Number.isFinite(monthlyWithdrawal) ? Math.max(0, monthlyWithdrawal) : 0;
  const monthlyRate = effectiveMonthlyRate(netAnnualReturn(input.investment.retirementGrossReturnRate, input.investment.retirementFeeRate));
  // 使用者輸入皆以「今天物價」計價，換算到退休當月帳面金額後逐月模擬
  let balance = assetValue * growthFactor(input.economy.inflationRate, retirementMonth - asOf);
  const records = result.records.map(record => {
    balance = Math.max(0, balance * (1 + monthlyRate) - withdrawalValue * growthFactor(input.economy.inflationRate, record.month - asOf));
    return { ...record, portfolioNominal: balance, today: realValue(balance, input.economy.inflationRate, record.month - asOf) };
  });
  const ending = records.at(-1)?.today ?? 0;
  const depleted = withdrawalValue > 0 ? records.find(r => r.portfolioNominal <= 0)?.age : undefined;
  // 表格每 5 年一列，取該年最後一個月；第一列是退休當下（等於上方輸入），
  // 最後一列等於標題的結餘，三處數字對得起來（稽核 P2）
  const yearlyRecords = [
    { month: retirementMonth, age: input.profile.retirementAge, today: assetValue },
    ...records.filter((r, index) => (index + 1) % 60 === 0 || index === records.length - 1)
      .map(r => ({ month: r.month, age: r.age, today: r.today }))
  ];
  return <main className="standalone-tool"><header><span className="eyebrow">{t.cashflow.eyebrow}</span><h1>{t.cashflow.title}</h1><p>{t.cashflow.intro}</p></header><section className="tool-form"><Field label={t.cashflow.assetsLabel} value={assets} onChange={setAssets} suffix={t.common.units.money} min={0} step={10000} /><Field label={t.cashflow.withdrawalLabel} value={monthlyWithdrawal} onChange={setMonthlyWithdrawal} suffix={`${t.common.units.money}/${t.common.units.month}`} min={0} step={1000} hint={t.cashflow.withdrawalHint} /><p>{t.cashflow.assetsNote(formatMoney(defaultAssetsToday))}</p></section><section className="investment-answer"><span>{t.cashflow.answerPrefix(input.profile.longevityAge)}</span><h2>{formatMoney(ending)}</h2><p>{depleted !== undefined ? t.cashflow.depleted(depleted) : t.cashflow.notDepleted}</p></section><h2>{t.cashflow.yearlyTitle}</h2><table className="scenario-table"><thead><tr><th>{t.cashflow.colAge}</th><th>{t.cashflow.colBalance}</th></tr></thead><tbody>{yearlyRecords.map(r => <tr key={r.month}><td>{t.cashflow.ageLabel(r.age)}</td><td>{formatMoney(r.today)}</td></tr>)}</tbody></table><p className="section-footnote">{t.cashflow.footnote}</p></main>;
}
