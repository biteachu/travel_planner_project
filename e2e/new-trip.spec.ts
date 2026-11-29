import { test, expect } from "@playwright/test";
import { examples } from "../src/lib/examples";

test("new trip clears previous conditions and starts at step one while preserving books", async ({
  page,
}) => {
  await page.addInitScript((trip) => {
    localStorage.setItem(
      "travel-brief-v1",
      JSON.stringify({
        brief: { ...trip.brief, additionalAnswers: "이전 여행의 답변" },
        step: 2,
      }),
    );
    localStorage.setItem("travel-books-v1", JSON.stringify([trip]));
  }, examples[0]);
  await page.goto("/");
  await page.getByRole("button", { name: "내 여행책 만들기" }).click();
  await expect(page.locator(".form-step")).toHaveText("1 / 3");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("travel-brief-v1") || "null")?.step,
      ),
    )
    .toBe(0);
  const data = await page.evaluate(() => ({
    draft: JSON.parse(localStorage.getItem("travel-brief-v1")!),
    books: JSON.parse(localStorage.getItem("travel-books-v1")!),
  }));
  expect(data.draft.brief.additionalAnswers || "").toBe("");
  expect(data.draft.brief.cities).toBe("");
  expect(data.books).toHaveLength(1);
});
