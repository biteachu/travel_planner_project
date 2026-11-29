import { test, expect } from "@playwright/test";
test("public example opens without generation, shows content and keeps editing tools out of reading", async ({
  page,
}, info) => {
  let generation = 0,
    lookup = 0;
  await page.route("**/api/chatgpt/status", (r) =>
    r.fulfill({ json: { available: false, connected: false } }),
  );
  await page.route("**/api/agent", (r) => {
    generation++;
    return r.abort();
  });
  await page.route("**/api/place-media", (r) => {
    lookup++;
    return r.abort();
  });
  await page.goto("/");
  await expect(page.locator(".hero-actions + .quiet-note")).not.toContainText(
    "ChatGPT",
  );
  await page.getByRole("button", { name: /AI 실제 생성 예시/ }).click();
  await expect(page.locator(".book-cover h1")).toHaveText(
    "도쿄 동쪽을 걷는 3일",
  );
  await expect(
    page.getByRole("button", { name: "가이드북 내용 보강", exact: true }),
  ).not.toBeVisible();
  await expect(
    page.getByRole("button", { name: "장소별 사진 채우기", exact: true }),
  ).not.toBeVisible();
  await expect(page.locator(".book-photo-spread img")).toHaveCount(1);
  if (info.project.name === "mobile") {
    await expect(page.locator(".reader-scroll-hint")).toBeVisible();
    const sizes = await page
      .getByRole("tab", { name: "여행 일정", exact: true })
      .evaluate((el) => ({ width: el.clientWidth, content: el.scrollWidth }));
    expect(sizes.width).toBeGreaterThanOrEqual(sizes.content);
  }
  await page.getByRole("tab", { name: "지도·동선", exact: true }).click();
  await page
    .getByRole("button", { name: "지도에서 동선 보기", exact: true })
    .click();
  await expect(page.locator(".journey-route-header")).toContainText("6곳");
  await page.locator(".journey-days button").nth(2).click();
  await expect(page.locator(".journey-route-header")).toContainText("8곳");
  expect(generation).toBe(0);
  expect(lookup).toBe(0);
  await page.getByRole("tab", { name: "맛집·술집", exact: true }).click();
  await expect(page.locator(".dining-card")).toHaveCount(5);
  await page.getByRole("button", { name: "일정 다듬기", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "가이드북 내용 보강", exact: true }),
  ).toBeVisible();
});
