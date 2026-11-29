import { test, expect } from "@playwright/test";
import { examples } from "../src/lib/examples";
import fs from "node:fs/promises";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/agent", (route) => route.abort());
  await page.route("**/api/place-media", (route) =>
    route.fulfill({ json: { candidates: [] } }),
  );
});
test("shared expenses exclude nonparticipants, edit, undo and persist", async ({
  page,
}, info) => {
  const trip = structuredClone(examples[0]);
  trip.brief.people = 3;
  await page.addInitScript((t) => {
    if (!localStorage.getItem("travel-books-v1"))
      localStorage.setItem("travel-books-v1", JSON.stringify([t]));
  }, trip);
  const open = async () => {
    await page.goto("/");
    await page.getByRole("button", { name: "내 여행책", exact: true }).click();
    await page
      .getByRole("button", { name: new RegExp(trip.title + " ") })
      .filter({ hasNotText: "삭제" })
      .first()
      .click();
    await page
      .getByRole("button", { name: "가계부·정산", exact: true })
      .click();
  };
  await open();
  await page.getByLabel("지출 항목", { exact: true }).fill("공동 저녁");
  await page.getByLabel("지출 금액", { exact: true }).fill("30000");
  await page.getByLabel("지출 통화", { exact: true }).selectOption("KRW");
  await page.getByRole("checkbox", { name: "여행자 3", exact: true }).uncheck();
  await expect(page.getByLabel("지출 금액", { exact: true })).toHaveValue(
    "30,000",
  );
  await page.getByRole("button", { name: "지출 추가", exact: true }).click();
  await expect(page.locator(".ledger-transfers")).toContainText(
    "여행자 2 → 여행자 1",
  );
  await expect(page.locator(".ledger-transfers")).toContainText("15,000");
  await expect(page.locator(".ledger-transfers")).not.toContainText("여행자 3");
  await open();
  await expect(page.locator(".ledger-expense")).toHaveCount(1);
  await page
    .getByRole("button", { name: "공동 저녁 수정", exact: true })
    .click();
  await page.getByLabel("지출 금액", { exact: true }).fill("10000");
  await expect(page.getByLabel("지출 금액", { exact: true })).toHaveValue(
    "10000",
  );
  await page.getByRole("button", { name: "수정 저장", exact: true }).click();
  await expect(page.locator(".ledger-total")).toHaveText("₩10,000");
  await expect(page.locator(".ledger-transfers")).toContainText("5,000");
  await page
    .getByRole("button", { name: "공동 저녁 삭제", exact: true })
    .click();
  await expect(page.locator(".ledger-expense")).toHaveCount(0);
  await page.getByRole("button", { name: "방금 삭제한 지출 되돌리기" }).click();
  await expect(page.locator(".ledger-expense")).toHaveCount(1);
  await expect(page.locator(".ledger-total")).toContainText("10,000");
  await expect(page.locator(".ledger-transfers")).toContainText("5,000");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  if (process.env.CAPTURE_LEDGER) {
    await fs.mkdir("screenshots/2026-11-29-ledger", { recursive: true });
    const target = page.locator(
      info.project.name === "mobile" ? ".ledger-overview" : ".travel-ledger",
    );
    await target.screenshot({
      style: ".site-header,.toast{visibility:hidden!important}",
      path: `screenshots/2026-11-29-ledger/${info.project.name}.png`,
    });
  }
  await page.getByRole("button", { name: "가이드북", exact: true }).click();
  await page.getByRole("tab", { name: "지도·동선", exact: true }).click();
  await expect(
    page.locator(".journey-map-canvas, .journey-map-empty"),
  ).toHaveCount(1);
});
test("solo records reject empty participants and retain decimal currency", async ({
  page,
}) => {
  const trip = structuredClone(examples[0]);
  trip.brief.people = 1;
  await page.addInitScript(
    (t) => localStorage.setItem("travel-books-v1", JSON.stringify([t])),
    trip,
  );
  await page.goto("/");
  await page.getByRole("button", { name: "내 여행책", exact: true }).click();
  await page
    .getByRole("button", { name: new RegExp(trip.title + " ") })
    .filter({ hasNotText: "삭제" })
    .first()
    .click();
  await page.getByRole("button", { name: "가계부·정산", exact: true }).click();
  await page.getByLabel("지출 항목", { exact: true }).fill("입장권");
  await page
    .getByLabel("지출 금액", { exact: true })
    .pressSequentially("1234.50");
  await page.getByLabel("지출 통화", { exact: true }).selectOption("USD");
  await page.getByRole("checkbox", { name: "나", exact: true }).uncheck();
  await expect(page.getByLabel("지출 금액", { exact: true })).toHaveValue(
    "1,234.50",
  );
  await page.getByRole("button", { name: "지출 추가", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "참여자" }),
  ).toBeVisible();
  await expect(page.locator(".ledger-expense")).toHaveCount(0);
  await page.getByRole("checkbox", { name: "나", exact: true }).check();
  await page.getByRole("button", { name: "지출 추가", exact: true }).click();
  await expect(page.locator(".ledger-total")).toContainText("1,234.50");
  await expect(page.locator(".ledger-transfers")).toHaveCount(0);
});
