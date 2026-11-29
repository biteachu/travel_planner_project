import { test, expect } from "@playwright/test";
import { tokyoExample } from "../src/lib/public-example";

test("pins and photos survive review; free reconnection sends no brief or API key", async ({
  page,
}) => {
  const trip = structuredClone(tokyoExample);
  trip.isExample = false;
  trip.days = [trip.days[0]];
  trip.brief.endDate = trip.brief.startDate;
  trip.bases = [{ ...trip.bases[0], nights: 0 }];
  trip.placeGuides = trip.placeGuides?.filter((g) =>
    trip.days[0].activities.some((a) => a.id === g.activityId),
  );
  let reviewedWithVisuals = false,
    reconnected = false;
  await page.addInitScript(
    (t) =>
      localStorage.setItem(
        "travel-pending-v1",
        JSON.stringify({
          brief: t.brief,
          outline: {
            title: t.title,
            summary: t.summary,
            bases: t.bases,
            questions: [],
          },
          research: { text: "", sources: t.sources, method: "test" },
          days: t.days,
          trip: t,
          phase: "locations",
          repairCount: 2,
          id: t.id,
        }),
      ),
    trip,
  );
  await page.route("**/api/chatgpt/status", (route) =>
    route.fulfill({ json: { available: false, connected: false } }),
  );
  await page.route("**/api/agent", async (route) => {
    const { stage, payload } = route.request().postDataJSON();
    if (stage === "review") {
      reviewedWithVisuals = payload.trip.visuals.photos.length > 0;
      const result = { ...payload.trip };
      delete result.visuals;
      await route.fulfill({
        json: { result, repairDates: [], reviewWarnings: [] },
      });
    } else await route.fulfill({ json: { result: payload.trip } });
  });
  await page.route("**/api/place-media", async (route) => {
    const data = route.request().postDataJSON();
    if (data.mediaDay) {
      expect(data).not.toHaveProperty("brief");
      expect(data).not.toHaveProperty("key");
      reconnected = true;
      await route.fulfill({ json: { visuals: data.visuals } });
    } else await route.fulfill({ json: { candidates: [] } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "API 키 설정", exact: true }).click();
  await page.getByLabel("API 키", { exact: true }).fill("test-only-media");
  await page.getByRole("button", { name: "닫기", exact: true }).click();
  await page
    .getByRole("button", { name: "이어서 만들기", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "가이드북", exact: true }),
  ).toBeVisible();
  expect(reviewedWithVisuals).toBe(true);
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem("travel-books-v1")!)[0],
  );
  expect(saved.visuals.photos.length).toBeGreaterThan(0);
  expect(saved.visuals.places.length).toBeGreaterThan(0);
  await page.getByRole("button", { name: "일정 다듬기", exact: true }).click();
  await page
    .getByRole("button", { name: "사진·지도 다시 연결", exact: true })
    .click();
  await expect(page.getByText(/일정 6개 · 지도/)).toBeVisible();
  expect(reconnected).toBe(true);
});
