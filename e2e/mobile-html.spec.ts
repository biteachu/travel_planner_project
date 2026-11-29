import { test, expect, chromium, webkit } from "@playwright/test";
import fs from "node:fs/promises";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { examples } from "../src/lib/examples";
import photos from "./fixtures/kansai-photos.json";
import { createGuidebookExport } from "../src/lib/export";
import { initialLedger } from "../src/lib/ledger";
for (const engine of ["chromium", "webkit"] as const)
  test(`standalone HTML on mobile ${engine}: offline photos, text, navigation`, async ({}, info) => {
    test.skip(
      info.project.name !== "desktop",
      "Independent mobile browser contexts are created below.",
    );
    test.setTimeout(60000);
    const trip = structuredClone(examples[0]);
    trip.summary = "테스트 여행 경비는 1000000원입니다.";
    trip.ledger = initialLedger(1);
    trip.ledger.members[0].name = "PRIVATE_LEDGER_MEMBER";
    trip.visuals = { photos, places: [] };
    const image =
      "data:image/jpeg;base64," +
      (
        await sharp({
          create: {
            width: 240,
            height: 160,
            channels: 3,
            background: "#0754f8",
          },
        })
          .jpeg()
          .toBuffer()
      ).toString("base64");
    const record = createGuidebookExport(
      trip,
      undefined,
      Object.fromEntries(photos.map((p) => [p.file, image])),
    );
    expect(record.html).not.toContain("PRIVATE_LEDGER_MEMBER");
    const file = info.outputPath(`${engine}-mobile.html`);
    await fs.writeFile(file, record.html);
    const browser =
      engine === "webkit"
        ? await webkit.launch({ channel: "" })
        : await chromium.launch({ channel: "chrome" });
    try {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        offline: true,
      });
      const page = await context.newPage();
      const requests: string[] = [];
      page.on("request", (r) => {
        if (/^https?:/.test(r.url())) requests.push(r.url());
      });
      await page.goto(pathToFileURL(file).href);
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator(".book-cover")).toContainText("1,000,000원");
      expect(
        await page.evaluate(() => document.fonts.check('16px "Pretendard"')),
      ).toBe(true);
      await expect(page.locator(".book-photo-spread img")).toHaveCount(
        photos.length,
      );
      expect(
        await page
          .locator(".book-photo-spread img")
          .evaluateAll((imgs) =>
            imgs.every((i) => (i as HTMLImageElement).naturalWidth > 0),
          ),
      ).toBe(true);
      for (const width of [320, 390, 430, 844]) {
        await page.setViewportSize({
          width,
          height: width === 844 ? 390 : 844,
        });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('.book-contents a[href="#day-1"]').click();
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
      await page.locator(".book-day > summary").nth(1).click();
      await expect(page.locator(".book-day").nth(1)).not.toHaveAttribute(
        "open",
        "",
      );
      await page.locator(".book-day > summary").nth(1).click();
      await expect(page.locator(".book-day").nth(1)).toHaveAttribute(
        "open",
        "",
      );
      await page.getByRole("link", { name: "가이드북 맨 위로 이동" }).click();
      await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBeLessThan(5);
      expect(requests).toEqual([]);
      expect(await page.locator("script").count()).toBe(0);
      await context.close();
    } finally {
      await browser.close();
    }
  });
