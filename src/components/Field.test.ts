import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Field } from "./Field";

describe("Field thousands separators", () => {
  it("shows 80,000 with grouping instead of bare 80000", () => {
    const html = renderToStaticMarkup(
      createElement(Field, { label: "Current savings", value: 80000, onChange: () => {} })
    );
    expect(html).toContain('value="80,000"');
  });

  it("shows 25,000 for monthly amounts and empty for NaN", () => {
    const monthly = renderToStaticMarkup(
      createElement(Field, { label: "Monthly", value: 25000, onChange: () => {} })
    );
    expect(monthly).toContain('value="25,000"');
    const empty = renderToStaticMarkup(
      createElement(Field, { label: "Empty", value: Number.NaN, onChange: () => {} })
    );
    expect(empty).toContain('value=""');
  });

  it("keeps one decimal for step 0.5 values", () => {
    const html = renderToStaticMarkup(
      createElement(Field, { label: "Return", value: 6.5, onChange: () => {}, step: 0.5 })
    );
    expect(html).toContain('value="6.5"');
  });
});
