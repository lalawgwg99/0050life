import { describe, expect, it } from "vitest";
import { formatMoney, setDisplaySettings } from "./format";

describe("formatMoney currency symbols", () => {
  it("shows NT$ for TWD in English locale (not bare $)", () => {
    setDisplaySettings({ currency: "TWD", locale: "en" });
    expect(formatMoney(3847920)).toBe("NT$3,847,920");
  });

  it("shows NT$ for TWD in Chinese locale", () => {
    setDisplaySettings({ currency: "TWD", locale: "zh-TW" });
    expect(formatMoney(3847920)).toBe("NT$3,847,920");
  });

  it("shows US$ for USD and € for EUR", () => {
    setDisplaySettings({ currency: "USD", locale: "en" });
    expect(formatMoney(1000)).toBe("US$1,000");
    setDisplaySettings({ currency: "EUR", locale: "en" });
    expect(formatMoney(1000)).toBe("€1,000");
  });

  it("returns -- for non-finite values", () => {
    setDisplaySettings({ currency: "TWD", locale: "zh-TW" });
    expect(formatMoney(NaN)).toBe("--");
  });
});
