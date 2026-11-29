import { expect, it, vi } from "vitest";
import { runAgent } from "../src/lib/agents";
import { examples } from "../src/lib/examples";
import { advancePipeline, createCheckpoint } from "../src/lib/pipeline";

function fixture() {
  const trip = structuredClone(examples[0]);
  trip.brief.endDate = trip.brief.startDate;
  trip.brief.preferences = "관광 1곳, 점심 1곳, 산책 1곳 등 3개 활동";
  trip.brief.additionalAnswers = "10시부터 16시까지";
  const day = {
    ...trip.days[0],
    activities: trip.days[0].activities.slice(0, 3).map((a, i) => ({
      ...a,
        title: i===2 ? "공원 산책" : a.title,
      kind: ["관광", "식사", "휴식"][i] as "관광" | "식사" | "휴식",
      placeName: `Place ${i}`,
      placeCity: "Tokyo",
      searchNames: [`Place ${i}`],
    })),
  };
  return {
    trip,
    day,
    input: {
      brief: trip.brief,
      date: day.date,
      previousDays: [],
      outline: {
        title: trip.title,
        summary: trip.summary,
        bases: [{ ...trip.bases[0], nights: 0 }],
        questions: [],
      },
      research: { text: "", sources: trip.sources, method: "fixture" },
    },
  };
}
it("rejects an incomplete day before budget/curation and preserves the checkpoint", async () => {
  const { trip, day, input } = fixture();
  const state = createCheckpoint(trip.brief, input.outline);
  state.phase = "days";
  state.research = input.research;
  await expect(
    advancePipeline(state, async () => ({
      result: { ...day, activities: day.activities.slice(0, 1) },
    })),
  ).rejects.toThrow(/활동/);
  expect(state.days).toEqual([]);
});
it("repairs malformed generated days once using concrete diagnostics, not downstream generic warnings", async () => {
  const { day, input } = fixture();
  const generate = vi
    .fn()
    .mockResolvedValueOnce({ ...day, activities: day.activities.slice(0, 1) })
    .mockResolvedValueOnce(day);
  const result = await runAgent(
    "test",
    "day",
    input,
    new AbortController().signal,
    { generate, check: vi.fn() } as any,
  );
  expect(generate).toHaveBeenCalledTimes(2);
  expect((result as any).result.activities).toHaveLength(3);
  expect(JSON.stringify(generate.mock.calls[1][1])).toContain("활동");
});
it("does not accept repetitive text and missing canonical names even when JSON parses", async () => {
  const { day, input } = fixture();
  day.activities[0].alternative = "(끝)".repeat(80);
  day.activities[1].placeName = "";
  const generate = vi.fn().mockResolvedValue(day);
  await expect(
    runAgent("test", "day", input, new AbortController().signal, {
      generate,
      check: vi.fn(),
    } as any),
  ).rejects.toThrow();
  expect(generate).toHaveBeenCalledTimes(2);
});
