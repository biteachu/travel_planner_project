import { test, expect } from "vitest";
import { formatMoneyText } from "../src/lib/number-format";
import { groupedNumber } from "../src/components/AmountInput";
test("currency amounts are grouped without changing dates, URLs or decimals", () => {
  expect(
    formatMoneyText(
      "1000000원, 12345.67 USD · 2027-01-01 · https://example.com/123456원",
    ),
  ).toBe(
    "1,000,000원, 12,345.67 USD · 2027-01-01 · https://example.com/123456원",
  );
  expect(formatMoneyText("1,000,000원")).toBe("1,000,000원");
  expect(groupedNumber("1000000.50")).toBe("1,000,000.50");
});
