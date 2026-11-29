import { it, expect } from "vitest";
import { matchOpenMapPlace } from "../src/lib/open-map-places";
const center = [
  { title: "Test city", lat: 35, lon: 139, sourceUrl: "https://example.com" },
];
const feature = (
  name: string,
  key = "shop",
  value = "confectionery",
  lon = 139,
) => ({
  properties: {
    name,
    osm_key: key,
    osm_value: value,
    osm_id: 1,
    osm_type: "N",
    locality: "上野一丁目",
  },
  geometry: { type: "Point", coordinates: [lon, 35] },
});
it("rejects homonyms in distant cities and ambiguous chain branches", () => {
  expect(matchOpenMapPlace("ハス", [], center, [feature("バス")])).toBeUndefined();
  expect(
    matchOpenMapPlace("Cafe", [], center, [
      feature("Cafe", "amenity", "cafe", 130),
    ]),
  ).toBeUndefined();
  expect(
    matchOpenMapPlace("Cafe", [], center, [
      feature("Cafe"),
      {
        ...feature("Cafe", "amenity", "cafe", 139.01),
        properties: { ...feature("Cafe").properties, osm_id: 2 },
      },
    ]),
  ).toBeUndefined();
});
it("does not turn station bicycle rentals or market clocks into a destination", () => {
  expect(
    matchOpenMapPlace("JR上野駅", [], center, [
      feature("JR上野駅", "amenity", "bicycle_rental"),
    ]),
  ).toBeUndefined();
  expect(
    matchOpenMapPlace("アメ横", [], center, [
      feature("アメ横", "amenity", "clock"),
    ]),
  ).toBeUndefined();
});
it("checks branch locality when the public name omits the branch suffix", () => {
  expect(
    matchOpenMapPlace("菓子店", ["菓子店 上野店"], center, [feature("菓子店")])
      ?.sourceUrl,
  ).toBe("https://www.openstreetmap.org/node/1");
  expect(
    matchOpenMapPlace("菓子店", ["菓子店 新宿店"], center, [feature("菓子店")]),
  ).toBeUndefined();
});
it("preserves station entrance and street reference semantics", () => {
  expect(
    matchOpenMapPlace("東京メトロ上野駅", [], center, [
      feature("東京メトロ上野駅", "railway", "subway_entrance"),
    ])?.reference,
  ).toBe(true);
  expect(
    matchOpenMapPlace("アメ横", [], center, [
      feature("アメ横通り", "highway", "pedestrian"),
    ])?.reference,
  ).toBe(true);
});
