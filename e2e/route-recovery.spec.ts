import { test, expect } from "@playwright/test";
import { examples } from "../src/lib/examples";

test("부분 연결 여행책의 누락된 이동·휴식 핀을 복구하고 다음 날짜도 검색한다", async ({
  page,
}) => {
  const trip = structuredClone(examples[0]);
  const base = trip.days[0].activities[0];
  trip.title = "누락 지도 회귀 검사";
  trip.days = trip.days.slice(0, 2).map((d, i) => ({
    ...d,
    city: "오사카",
    activities: [
      {
        ...base,
        id: `${i}-1`,
        title: "공항 도착",
        kind: "이동",
        placeName: "간사이공항역",
        transport: "",
      },
      { ...base, id: `${i}-2`, title: "기존 장소", kind: "관광" },
      {
        ...base,
        id: `${i}-3`,
        title: "산책과 휴식",
        kind: "휴식",
        placeName: "오사카성",
        searchNames: ["Osaka Castle"],
      },
      {
        ...base,
        id: `${i}-4`,
        title: "아직 정하지 않은 식당",
        kind: "식사",
        placeName: "",
      },
    ],
  }));
  trip.visuals = {
    photos: [],
    places: [
      {
        activityId: "0-2",
        activityTitle: "기존 장소",
        city: "오사카",
        title: "기존 장소",
        lat: 34.69,
        lon: 135.5,
        sourceUrl: "https://ko.wikipedia.org/wiki/Test",
      },
    ],
  };
  await page.addInitScript(
    (t) => localStorage.setItem("travel-books-v1", JSON.stringify([t])),
    trip,
  );
  const requests: string[] = [];
  await page.route("**/api/place-media", async (route) => {
    const body = route.request().postDataJSON();
    if (body.route && !body.photos) requests.push(body.query);
    const candidates =
      body.route && !body.photos && body.query !== "아직 정하지 않은 식당"
        ? [
            {
              title: body.query,
              lat: body.query === "간사이공항역" ? 34.43 : 34.68,
              lon: body.query === "간사이공항역" ? 135.23 : 135.52,
              sourceUrl: "https://ko.wikipedia.org/wiki/Test",
            },
          ]
        : [];
    await route.fulfill({ json: { candidates } });
  });
  await page.route("https://tiles.openfreemap.org/styles/liberty", (route) =>
    route.fulfill({
      json: {
        version: 8,
        sources: {},
        layers: [
          {
            id: "background",
            type: "background",
            paint: { "background-color": "#eee" },
          },
        ],
      },
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "내 여행책", exact: true }).click();
  await page
    .getByRole("button", { name: new RegExp(trip.title + " 2026") })
    .click();
  await page.getByRole("button", { name: "가이드북", exact: true }).click();
  await page.getByRole("tab", { name: "지도·동선" }).click();
  await page
    .getByRole("button", { name: "지도에서 동선 보기", exact: true })
    .click();
  await expect(page.locator(".journey-pin")).toHaveCount(3);
  expect(requests).toEqual([
    "간사이공항역",
    "오사카성",
    "아직 정하지 않은 식당",
  ]);
  await expect(
    page.getByRole("button", { name: "누락된 1개 장소 다시 찾기" }),
  ).toBeVisible();
  await page.locator(".journey-days button").nth(1).click();
  await expect(page.locator(".journey-route-header")).toContainText("DAY 02");
  await expect(
    page.getByRole("button", { name: "누락된 1개 장소 다시 찾기" }),
  ).toBeVisible();
  expect(requests).toContain("기존 장소");
  await page.getByText("보관·다운로드", { exact: true }).click();
  await page.getByRole("button", { name: "이 브라우저에 보관", exact: true }).click();
  const stored = await page.evaluate(
    () => JSON.parse(localStorage.getItem("travel-books-v1")!)[0],
  );
  expect(stored.visuals.places).toHaveLength(6);
});
