import { describe, expect, it } from "vitest";
import type { PlanningInput } from "./types";
import { validateInput } from "./validation";

const validInput: PlanningInput = {
  asOf: { year: 2026, month: 9 },
  profile: { birthYearROC: 80, birthMonth: 4, retirementAge: 65, longevityAge: 90, calendar: "roc", currency: "TWD" },
  spending: { monthlyToday: 50_000 },
  economy: { inflationRate: 0.02 },
  laborInsurance: {
    enabled: true,
    insuredYearsNow: 10,
    insuredYearsFuture: 29,
    futureYearsMode: "custom",
    averageSalaryToday: 45_800,
    salaryGrowthRate: 0.02,
    claimAge: 65,
    indexation: "threshold"
  },
  nationalPension: { enabled: false, insuredYears: 0, aFormulaEligible: false, indexation: "threshold" },
  laborPension: {
    enabled: true,
    balanceNow: 300_000,
    seniorityYearsNow: 10,
    seniorityYearsFuture: 29,
    futureYearsMode: "custom",
    monthlyWageToday: 45_800,
    wageGrowthRate: 0.02,
    employerRate: 0.06,
    voluntaryRate: 0.06,
    returnRate: 0.03,
    claimAge: 65,
    mode: "lump"
  },
  investment: {
    holdings: [{ id: "core", name: "0050", valueNow: 1_000_000, monthlyContributionToday: 20_000, grossReturnRate: 0.08, feeRate: 0.003 }],
    contributionGrowthRate: 0.02,
    retirementAllocation: "balanced",
    retirementGrossReturnRate: 0.05,
    retirementFeeRate: 0.003
  },
  partTime: { enabled: false, monthlyToday: 0, startAge: 65, endAge: 70, growthRate: 0.02 }
};

describe("input validation", () => {
  it("accepts a coherent planning case", () => {
    expect(validateInput(validInput)).toEqual([]);
  });

  it("rejects invalid timing and monthly pension eligibility", () => {
    const invalid: PlanningInput = {
      ...validInput,
      profile: { ...validInput.profile, retirementAge: 50, longevityAge: 49 },
      laborInsurance: { ...validInput.laborInsurance, claimAge: 59 },
      laborPension: {
        ...validInput.laborPension,
        seniorityYearsNow: 2,
        seniorityYearsFuture: 3,
        claimAge: 50,
        mode: "monthly"
      }
    };
    const errors = validateInput(invalid);
    expect(errors.some((error) => error.message.includes("規劃年齡"))).toBe(true);
    expect(errors.some((error) => error.message.includes("勞保最早"))).toBe(true);
    expect(errors.some((error) => error.message.includes("勞退請領年齡"))).toBe(true);
    expect(errors.some((error) => error.message.includes("未滿 15 年"))).toBe(true);
  });

  it("rejects missing values before attempting date calculations", () => {
    const invalid = {
      ...validInput,
      profile: { ...validInput.profile, birthMonth: Number.NaN },
      investment: {
        ...validInput.investment,
        holdings: [{ ...validInput.investment.holdings[0], monthlyContributionToday: Number.NaN }]
      }
    };
    expect(validateInput(invalid).map((error) => error.message)).toEqual([
      "出生月份需要填入數字。",
      "0050 每月投入需要填入數字。"
    ]);
  });

  it("tags holding errors with the holding id so the error jump lands on the right holding", () => {
    const invalid: PlanningInput = {
      ...validInput,
      investment: {
        ...validInput.investment,
        holdings: [
          { ...validInput.investment.holdings[0] },
          { id: "second", name: "台積電", valueNow: 0, monthlyContributionToday: Number.NaN, grossReturnRate: 0.08, feeRate: 0.003 }
        ]
      }
    };
    const errors = validateInput(invalid);
    const missing = errors.find((error) => error.message === "台積電 每月投入需要填入數字。");
    expect(missing?.field).toBe("每月投入");
    expect(missing?.holdingId).toBe("second");
    expect(missing?.step).toBe(4);

    const negative: PlanningInput = {
      ...validInput,
      investment: {
        ...validInput.investment,
        holdings: [
          { ...validInput.investment.holdings[0] },
          { id: "second", name: "台積電", valueNow: -100, monthlyContributionToday: 0, grossReturnRate: 0.08, feeRate: 0.003 }
        ]
      }
    };
    const negativeError = validateInput(negative).find((error) => error.message === "台積電 目前市值不可為負數。");
    expect(negativeError?.holdingId).toBe("second");
  });

  it("rejects negative years, impossible ranges, and rates outside the rules", () => {
    const invalid: PlanningInput = {
      ...validInput,
      laborInsurance: { ...validInput.laborInsurance, insuredYearsNow: -1 },
      laborPension: { ...validInput.laborPension, voluntaryRate: 0.07 },
      partTime: { ...validInput.partTime, enabled: true, startAge: 70, endAge: 60 }
    };
    const errors = validateInput(invalid);
    expect(errors.some((error) => error.message.includes("勞保年資"))).toBe(true);
    expect(errors.some((error) => error.message.includes("最多為 6%"))).toBe(true);
    expect(errors.some((error) => error.message.includes("兼職結束年齡"))).toBe(true);
  });

  it("ignores unused part-time details when the option is off", () => {
    const input: PlanningInput = {
      ...validInput,
      partTime: { enabled: false, monthlyToday: -1, startAge: 80, endAge: 60, growthRate: -1 }
    };
    expect(validateInput(input)).toEqual([]);
  });

  it("ignores manual future years while automatic coverage is selected", () => {
    const input: PlanningInput = {
      ...validInput,
      laborInsurance: { ...validInput.laborInsurance, futureYearsMode: "until-retirement", insuredYearsFuture: Number.NaN },
      laborPension: { ...validInput.laborPension, futureYearsMode: "until-retirement", seniorityYearsFuture: Number.NaN }
    };
    expect(validateInput(input)).toEqual([]);
  });

  it("requires a positive national pension year count when enabled", () => {
    const input: PlanningInput = {
      ...validInput,
      nationalPension: { ...validInput.nationalPension, enabled: true, insuredYears: 0 }
    };
    expect(validateInput(input).some((error) => error.message.includes("國保年資"))).toBe(true);
  });

  it("does not allow delayed claiming in the combined labor and national pension case", () => {
    const input: PlanningInput = {
      ...validInput,
      laborInsurance: { ...validInput.laborInsurance, insuredYearsNow: 10, insuredYearsFuture: 0, claimAge: 70 },
      nationalPension: { ...validInput.nationalPension, enabled: true, insuredYears: 5 }
    };
    expect(validateInput(input).some((error) => error.message.includes("不能套用延後請領"))).toBe(true);
  });

  it("rejects medical inflation rate at or below -100%", () => {
    const input: PlanningInput = {
      ...validInput,
      spending: { ...validInput.spending, medicalInflationRate: -1 }
    };
    expect(validateInput(input).some((error) => error.field === "醫療費每年增加")).toBe(true);
  });

  it("rejects impossible insured years and out-of-range growth rates (2026-12-07 audit)", () => {
    const tooManyYears: PlanningInput = {
      ...validInput,
      laborInsurance: { ...validInput.laborInsurance, insuredYearsNow: 100 }
    };
    expect(validateInput(tooManyYears).some((error) => error.field === "目前勞保年資")).toBe(true);

    const rentGrowth: PlanningInput = {
      ...validInput,
      spending: { ...validInput.spending, rentMonthlyToday: 10_000, rentInflationRate: 1 }
    };
    expect(validateInput(rentGrowth).some((error) => error.field === "房租每年上漲")).toBe(true);

    const salaryZero: PlanningInput = {
      ...validInput,
      laborInsurance: { ...validInput.laborInsurance, insuredYearsNow: 20, averageSalaryToday: 0 }
    };
    expect(validateInput(salaryZero).some((error) => error.field === "最高 60 個月平均投保薪資")).toBe(true);
  });

  it("allows retiring at the current age (retire now)", () => {
    const now: PlanningInput = {
      ...validInput,
      profile: { ...validInput.profile, birthYearROC: 65, birthMonth: 3, retirementAge: 50, longevityAge: 90 }
    };
    const errors = validateInput(now);
    expect(errors.some((error) => error.field === "想幾歲退休")).toBe(false);
  });

  it("skips validation for disabled pension modules", () => {
    const input: PlanningInput = {
      ...validInput,
      laborInsurance: { ...validInput.laborInsurance, enabled: false, insuredYearsNow: -5, averageSalaryToday: -100 },
      laborPension: { ...validInput.laborPension, enabled: false, balanceNow: -100 },
      nationalPension: { ...validInput.nationalPension, enabled: false }
    };
    expect(validateInput(input)).toEqual([]);
  });

  it("uses CE wording for birth year when calendar is ce", () => {
    const input: PlanningInput = {
      ...validInput,
      profile: { ...validInput.profile, calendar: "ce", birthYearROC: 200 }
    };
    const errors = validateInput(input);
    expect(errors.some((error) => error.message.includes("西元"))).toBe(true);
    expect(errors.some((error) => error.message.includes("民國"))).toBe(false);
  });
});
