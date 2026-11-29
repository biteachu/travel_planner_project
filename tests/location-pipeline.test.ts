import { it, expect, vi } from "vitest";
import {
  advancePipeline,
  createCheckpoint,
  checkpointSchema,
} from "../src/lib/pipeline";
import { examples } from "../src/lib/examples";
import { tokyoExample } from "../src/lib/public-example";
it("review cannot erase previously resolved photos and map pins", async () => {
  const trip = structuredClone(examples[0]);
  trip.visuals = {
    photos: [],
    places: [
      {
        activityId: trip.days[0].activities[0].id,
        activityTitle: trip.days[0].activities[0].title,
        city: trip.days[0].city,
        title: "Park",
        lat: 35,
        lon: 139,
        sourceUrl: "https://en.wikipedia.org/wiki/Park",
      },
    ],
  };
  const state = createCheckpoint(trip.brief, {
    title: trip.title,
    summary: trip.summary,
    bases: trip.bases,
    questions: [],
  });
  trip.visuals.photos = [
    {
      ...tokyoExample.visuals!.photos[0],
      activityId: trip.days[0].activities[0].id,
      activityTitle: trip.days[0].activities[0].title,
      city: trip.days[0].city,
    },
  ];
  state.trip = trip;
  state.days = trip.days;
  state.phase = "review";
  state.repairCount = 2;
  state.research = { text: "", sources: trip.sources, method: "test" };
  const response = structuredClone(trip);
  delete response.visuals;
  const next = await advancePipeline(state, async () => ({
    result: response,
    reviewWarnings: [],
    repairDates: [],
  }));
  expect(next.trip?.visuals).toEqual(trip.visuals);
});
it("persists per-day coordinate progress, retries failed days, and never accepts schedule edits from locate", async () => {
  const trip = structuredClone(examples[0]);
  let state = createCheckpoint(trip.brief, {
    title: trip.title,
    summary: trip.summary,
    bases: trip.bases,
    questions: [],
  });
  state.phase = "locations";
  state.trip = trip;
  state.days = trip.days;
  const call = vi.fn(async (_stage: string, payload: any) => {
    const result = structuredClone(payload.trip);
    result.days[0].title = "must not change";
    return { result };
  });
  state = await advancePipeline(state, call);
  expect(state.locationsCompleted).toBe(1);
  expect(state.trip?.days).toEqual(trip.days);
  await expect(
    advancePipeline(state, async () => {
      throw new Error("offline");
    }),
  ).rejects.toThrow("offline");
  expect(state.locationsCompleted).toBe(1);
  state = checkpointSchema.parse(JSON.parse(JSON.stringify(state)));
  while (state.phase === "locations")
    state = await advancePipeline(state, call);
  expect(state.phase).toBe("review");
  expect(call.mock.calls.map((c) => c[1].date)).toEqual(
    trip.days.map((d) => d.date),
  );
  expect(call.mock.calls.every((c) => c[0] === "locate")).toBe(true);
});
