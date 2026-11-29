import { expect, it } from "vitest";
import { tokyoExample } from "../src/lib/public-example";
import { dayPlaces } from "../src/lib/guide-visuals";
it("public example has all pins, licensed photos and concrete recommendations without private inputs", () => {
  const t = tokyoExample;
  expect(t.days.map((_, i) => dayPlaces(t, i).length)).toEqual([6, 8, 8]);
  expect(t.visuals!.photos.length).toBeGreaterThanOrEqual(3);
  expect(
    t.visuals!.photos.every((p) => p.credit && p.license && p.licenseUrl),
  ).toBe(true);
  expect(
    t.recommendations?.filter((r) => r.kind === "식당").length,
  ).toBeGreaterThan(2);
  expect(t.brief.reservations).toBe("");
  expect(t.brief.additionalAnswers).toBe("");
  expect(t.brief.fixedEvents).toEqual([]);
  expect(t.ledger).toBeUndefined();
});
