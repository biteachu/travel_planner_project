import { expect, it } from "vitest";
import { examples } from "../src/lib/examples";
import { routeTargets } from "../src/lib/route-targets";
it("reuses an explicitly written local venue name from another activity without translating prose", () => {
  const trip = structuredClone(examples[0]);
  const base = trip.days[0].activities[0];
  trip.days[0].activities = [
    {
      ...base,
      id: "walk",
      title: "후나오카 온천 주변 골목",
      description: "골목을 걷습니다.",
    },
    {
      ...base,
      id: "bath",
      title: "후나오카 온천에서 겨울 목욕",
      description: "후나오카 온천(船岡温泉)은 목욕탕입니다.",
    },
  ];
  trip.visuals = { photos: [], places: [] };
  expect(routeTargets(trip, 0)[0].aliases).toContain("船岡温泉");
});

it("repairs missing stops even when a day already has a pin, including transfers and rest", () => {
  const trip = structuredClone(examples[0]);
  const base = trip.days[0].activities[0];
  trip.days[0].activities = [
    { ...base, id: "linked", title: "기존 장소" },
    {
      ...base,
      id: "transfer",
      kind: "이동",
      title: "공항에서 숙소로",
      transport: "간사이공항역 → 오사카역 → 후쿠시마역 → 숙소",
    },
    {
      ...base,
      id: "rest",
      kind: "휴식",
      title: "목욕으로 하루 마무리",
      placeName: "후나오카 온천",
      placeCity: "교토",
      searchNames: ["船岡温泉"],
    },
  ];
  trip.visuals = {
    photos: [],
    places: [
      {
        activityId: "linked",
        activityTitle: "기존 장소",
        city: trip.days[0].city,
        title: "기존 장소",
        lat: 34,
        lon: 135,
        sourceUrl: "https://ko.wikipedia.org/wiki/Test",
      },
    ],
  };
  const targets = routeTargets(trip, 0);
  expect(targets.map((t) => t.activity.id)).toEqual(["transfer", "rest"]);
  expect(targets[0]).toMatchObject({ query: "후쿠시마역", reference: true });
  expect(targets[1]).toMatchObject({
    query: "후나오카 온천",
    city: "교토",
    aliases: ["船岡温泉"],
    reference: false,
  });
});

it("does not reuse stale title bindings and does not truncate a long day to ten stops", () => {
  const trip = structuredClone(examples[0]);
  const base = trip.days[0].activities[0];
  trip.days[0].activities = Array.from({ length: 12 }, (_, i) => ({
    ...base,
    id: String(i),
    title: `장소 ${i}`,
  }));
  trip.visuals = {
    photos: [],
    places: [
      {
        activityId: "0",
        activityTitle: "옛 제목",
        city: trip.days[0].city,
        title: "옛 장소",
        lat: 34,
        lon: 135,
        sourceUrl: "https://ko.wikipedia.org/wiki/Test",
      },
    ],
  };
  expect(routeTargets(trip, 0)).toHaveLength(12);
});
