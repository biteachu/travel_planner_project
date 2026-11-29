import { expect, it } from "vitest";
import {
  extractResearchedPlaces,
  selectResearchedPlaces,
} from "../src/lib/researched-places";
import { mergeResearch } from "../src/lib/research";
import {
  bindResearchedPlaces,
  routeQualityIssues,
} from "../src/lib/route-quality";
import { examples } from "../src/lib/examples";
import { advancePipeline, createCheckpoint } from "../src/lib/pipeline";
import { dayPlaces } from "../src/lib/guide-visuals";

const source = {
  id: "wv-1",
  title: "Test district",
  provider: "Wikivoyage" as const,
  url: "https://en.wikivoyage.org/w/index.php?oldid=1",
  checkedAt: "2026-11-29",
};
const listings = `{{eat|name=[[Test Restaurant|Test Cafe]]|lat=35.1|long=135.1|address=Street {{lang|ja|name}}|content=Text}}
{{sleep|name=Test Hotel|lat=35.2|long=135.2}}
{{see|name=Bad coordinates|lat=999|long=135}}
<!-- {{eat|name=Removed|lat=35|long=135}} -->
{{eat|name=Unknown|lat=|long=135}}
{{eat|name=Broken|lat=35|long=135`;

it("retains hotels and restaurants after long sightseeing sections", () => {
  const places = extractResearchedPlaces(
    Array.from(
      { length: 150 },
      (_, i) => `{{see|name=Sight ${i}|lat=35|long=135}}`,
    ).join("\n") +
      "\n" +
      listings,
    source.id,
    "Kyoto/North",
  );
  const selected = selectResearchedPlaces(places, 6);
  expect(selected.some((p) => p.kind === "eat")).toBe(true);
  expect(selected.some((p) => p.kind === "sleep")).toBe(true);
});

it("extracts structured venue coordinates, ignoring comments, empty coordinates and malformed templates", () => {
  const places = extractResearchedPlaces(listings, source.id, "Kyoto/North");
  expect(places.map((p) => p.name)).toEqual(["Test Cafe", "Test Hotel"]);
  expect(places[0]).toMatchObject({ lat: 35.1, lon: 135.1, kind: "eat" });
});

it("keeps source and place IDs connected across base research merges", () => {
  const research = mergeResearch(
    null,
    {
      text: "",
      sources: [source],
      method: "test",
      places: extractResearchedPlaces(listings, source.id, "Kyoto/North"),
    },
    "Kyoto",
    0,
    1,
  );
  expect(research.places?.[0]).toMatchObject({
    id: "base-0-wv-1-p0",
    sourceId: "base-0-wv-1",
  });
});

function fixture() {
  const trip = structuredClone(examples[0]);
  const research = {
    text: "",
    sources: [source],
    method: "test",
    places: extractResearchedPlaces(listings, source.id, "Kyoto/North"),
  };
  trip.sources = [source];
  trip.visuals = { photos: [], places: [] };
  trip.stories = [];
  trip.placeGuides = [];
  trip.recommendations = [];
  for (const day of trip.days)
    for (const a of day.activities) {
      a.researchedPlaceId = research.places[0].id;
      a.placeName = "Test Cafe";
      a.sourceIds = [source.id];
      a.venueCandidate = true;
      a.transport = "도보";
    }
  return { trip, research };
}

it("links each activity independently, including repeated places, with exact original pin numbering", () => {
  const { trip, research } = fixture();
  const bound = bindResearchedPlaces(trip, research);
  expect(bound.visuals?.places).toHaveLength(
    trip.days.flatMap((d) => d.activities).length,
  );
  expect(dayPlaces(bound, 0).map((p) => p.number)).toEqual(
    trip.days[0].activities.map((_, i) => i + 1),
  );
  expect(bound.visuals?.places[0].candidate).toBe(true);
  expect(routeQualityIssues(bound)).toEqual([]);
});

it("does not bind arbitrary IDs or mismatched names, and reports the missing activity number", () => {
  const { trip, research } = fixture();
  trip.days[0].activities[0].placeName = "Different business";
  trip.days[0].activities[0].searchNames = [];
  trip.days[0].activities[1].researchedPlaceId = "invented";
  const bound = bindResearchedPlaces(trip, research);
  expect(dayPlaces(bound, 0).map((p) => p.number)).not.toContain(1);
  expect(routeQualityIssues(bound).join(" ")).toContain("1번");
  expect(routeQualityIssues(bound).join(" ")).toContain("2번");
});

it("sends unresolved locations into pipeline repair and persists valid pins in the final checkpoint", async () => {
  const { trip, research } = fixture();
  const state = createCheckpoint(trip.brief, {
    title: trip.title,
    summary: trip.summary,
    bases: trip.bases,
    questions: [],
  });
  state.phase = "review";
  state.trip = trip;
  state.days = trip.days;
  state.research = research;
  const good = await advancePipeline(state, async () => ({
    result: trip,
    reviewWarnings: [],
    repairDates: [],
  }));
  expect(good.trip?.visuals?.places.length).toBe(
    trip.days.flatMap((d) => d.activities).length,
  );
  trip.days[0].activities[0].researchedPlaceId = "missing";
  const bad = await advancePipeline(state, async () => ({
    result: trip,
    reviewWarnings: [],
    repairDates: [],
  }));
  expect(bad.phase).toBe("repair");
  expect(bad.repairDate).toBe(trip.days[0].date);
});

it("flags Japan taxi legs but preserves locked bookings and leaves public transport alone", () => {
  const { trip, research } = fixture();
  trip.brief.country = "일본";
  const a = trip.days[0].activities[0];
  a.transport = "택시";
  a.locked = false;
  expect(
    routeQualityIssues(bindResearchedPlaces(trip, research)).join(" "),
  ).toContain("철도·지하철·버스");
  a.locked = true;
  expect(routeQualityIssues(bindResearchedPlaces(trip, research))).toEqual([]);
});
