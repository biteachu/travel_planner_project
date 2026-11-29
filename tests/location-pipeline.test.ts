import { it, expect, vi } from "vitest";
import {
  advancePipeline,
  createCheckpoint,
  checkpointSchema,
} from "../src/lib/pipeline";
import { examples } from "../src/lib/examples";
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
