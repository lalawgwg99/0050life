import type { PlanningInput } from "./types";

/**
 * 首屏「快算版」的 6 個欄位（借鏡 Vanguard Nest Egg／FIRECalc 的極簡輸入）：
 * 30 秒填完、即時看到「資產幾歲用完」；完整參數收進第二層（完整模式）。
 */
export interface QuickInput {
  /** 目前年齡（歲） */
  currentAge: number;
  /** 預計退休年齡（歲） */
  retirementAge: number;
  /** 已有儲蓄（今日幣值） */
  savings: number;
  /** 每月可投入（今日幣值） */
  monthlyInvestment: number;
  /** 退休後每月花費（今日幣值） */
  monthlySpending: number;
  /** 預估年化報酬率（百分比數字，例如 5 代表 5%） */
  returnRatePercent: number;
}

/** 6 欄都填了有效數字才計算；Field 清空時會給 NaN */
export function isQuickInputComplete(quick: QuickInput): boolean {
  return [
    quick.currentAge,
    quick.retirementAge,
    quick.savings,
    quick.monthlyInvestment,
    quick.monthlySpending,
    quick.returnRatePercent
  ].every((value) => Number.isFinite(value));
}

export type QuickField = keyof QuickInput;

export interface QuickIssue {
  field: QuickField;
  /** 對應 i18n quick.errors 的 key；UI 層負責翻譯，本模組保持純函數 */
  code: "needNumber" | "ageRange" | "retirementOrder" | "negative" | "returnRange";
}

/**
 * 快算驗證：填錯要明確報錯，不可以默默改值再算（2026-12-07 稽核 P1：
 * 退休年齡填 30 被偷偷改成 36 歲退休，還給出荒謬建議）。
 */
export function validateQuickInput(quick: QuickInput): QuickIssue[] {
  const issues: QuickIssue[] = [];
  const fields: QuickField[] = ["currentAge", "retirementAge", "savings", "monthlyInvestment", "monthlySpending", "returnRatePercent"];
  for (const field of fields) {
    if (!Number.isFinite(quick[field])) issues.push({ field, code: "needNumber" });
  }
  if (issues.length > 0) return issues;
  if (quick.currentAge < 18 || quick.currentAge > 100) issues.push({ field: "currentAge", code: "ageRange" });
  if (quick.retirementAge <= quick.currentAge) issues.push({ field: "retirementAge", code: "retirementOrder" });
  else if (quick.retirementAge > 110) issues.push({ field: "retirementAge", code: "ageRange" });
  for (const field of ["savings", "monthlyInvestment", "monthlySpending"] as const) {
    if (quick[field] < 0) issues.push({ field, code: "negative" });
  }
  if (quick.returnRatePercent <= -100 || quick.returnRatePercent > 100) issues.push({ field: "returnRatePercent", code: "returnRange" });
  return issues;
}

/** 不擋計算、只提醒假設不切實際的軟性警告 */
export function quickWarnings(quick: QuickInput): Array<"returnHigh" | "returnNegative"> {
  const warnings: Array<"returnHigh" | "returnNegative"> = [];
  if (!Number.isFinite(quick.returnRatePercent)) return warnings;
  if (quick.returnRatePercent > 12) warnings.push("returnHigh");
  if (quick.returnRatePercent < 0) warnings.push("returnNegative");
  return warnings;
}

/** 由完整 PlanningInput 推導快算初始值（回頭客直接看到自己的數字） */
export function quickInputFromPlanning(input: PlanningInput): QuickInput {
  const holdings = input.investment.holdings;
  const totalValue = holdings.reduce((sum, h) => sum + h.valueNow, 0);
  const totalMonthly = holdings.reduce((sum, h) => sum + h.monthlyContributionToday, 0);
  // 報酬用市值加權平均；市值全為 0 時退回第一筆，避免快算與完整版數字對不上
  const weightedReturn = totalValue > 0
    ? holdings.reduce((sum, h) => sum + h.valueNow * h.grossReturnRate, 0) / totalValue
    : holdings[0]?.grossReturnRate ?? 0.06;
  const birthYearCE = input.profile.birthYearROC + 1911;
  const exactAge = input.asOf.year - birthYearCE - (input.asOf.month < input.profile.birthMonth ? 1 : 0);
  const ltcMonthly = input.spending.longTermCareEnabled && (input.spending.longTermCareStartAge ?? 80) <= input.profile.retirementAge
    ? input.spending.longTermCareMonthlyToday ?? 0
    : 0;
  return {
    currentAge: Math.max(18, exactAge),
    retirementAge: input.profile.retirementAge,
    savings: totalValue,
    monthlyInvestment: totalMonthly,
    // 快算的「每月花費」是總支出：生活費＋房租＋醫療＋已開始的長照
    monthlySpending: input.spending.monthlyToday + (input.spending.rentMonthlyToday ?? 0) + (input.spending.medicalMonthlyToday ?? 0) + ltcMonthly,
    returnRatePercent: Math.round(weightedReturn * 1000) / 10
  };
}

/**
 * 快算 6 欄 → 完整 PlanningInput。
 * 只計算「自己的投資儲蓄」：勞保／國保／勞退／兼職四個模組全部關閉，
 * 呼叫端用完整版微調時再自行打開。holdingName 由呼叫端傳入已翻譯字串，
 * 保持此模組純函數、不碰 i18n。
 */
export function quickInputToPlanning(quick: QuickInput, base: PlanningInput, holdingName: string): PlanningInput {
  const today = new Date();
  const currentAge = Math.round(quick.currentAge);
  const retirementAge = Math.max(Math.round(quick.retirementAge), currentAge + 1);
  const returnRate = quick.returnRatePercent / 100;
  return {
    ...base,
    asOf: { year: today.getFullYear(), month: today.getMonth() + 1 },
    profile: {
      ...base.profile,
      birthYearROC: today.getFullYear() - currentAge - 1911,
      // 出生月用目前月份，讓「距離退休年數」剛好等於退休年齡－目前年齡，
      // 不會出現快算 29.1 年、完整版 29.3 年對不起來的情況（稽核 P3）
      birthMonth: today.getMonth() + 1,
      retirementAge,
      longevityAge: Math.max(base.profile.longevityAge, retirementAge + 1)
    },
    spending: {
      ...base.spending,
      monthlyToday: Math.max(0, quick.monthlySpending),
      rentMonthlyToday: 0,
      medicalMonthlyToday: 0,
      longTermCareEnabled: false,
      longTermCareMonthlyToday: 0
    },
    laborInsurance: { ...base.laborInsurance, enabled: false },
    nationalPension: { ...base.nationalPension, enabled: false },
    laborPension: { ...base.laborPension, enabled: false },
    partTime: { ...base.partTime, enabled: false },
    investment: {
      ...base.investment,
      holdings: [{
        id: "quick",
        name: holdingName,
        valueNow: Math.max(0, quick.savings),
        monthlyContributionToday: Math.max(0, quick.monthlyInvestment),
        grossReturnRate: returnRate,
        feeRate: 0.003
      }],
      retirementGrossReturnRate: returnRate
    }
  };
}

/**
 * 快算 → 完整表單的帶入：6 個數字帶入，但保留完整表單已填的細節，
 * 避免總支出默默變多（稽核問題 13：快算花費 50,000 帶入後變 65,000）。
 * 生活費 = 快算總花費 − 房租 − 醫療 − 已開始的長照（下限 0），總額不變；
 * 勞保／國保／勞退／兼職的開關與設定沿用完整表單。
 */
export function importQuickToFull(quick: QuickInput, base: PlanningInput, holdingName: string): PlanningInput {
  const mapped = quickInputToPlanning(quick, base, holdingName);
  const rent = base.spending.rentMonthlyToday ?? 0;
  const medical = base.spending.medicalMonthlyToday ?? 0;
  const ltc = base.spending.longTermCareEnabled && (base.spending.longTermCareStartAge ?? 80) <= mapped.profile.retirementAge
    ? base.spending.longTermCareMonthlyToday ?? 0
    : 0;
  return {
    ...mapped,
    spending: {
      ...base.spending,
      monthlyToday: Math.max(0, quick.monthlySpending - rent - medical - ltc)
    },
    laborInsurance: base.laborInsurance,
    nationalPension: base.nationalPension,
    laborPension: base.laborPension,
    partTime: base.partTime
  };
}
