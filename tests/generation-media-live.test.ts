import { it, expect } from "vitest";
import { findRoutePlace } from "../src/lib/place-media";
import { writeFile } from "node:fs/promises";
import { researchWikivoyage } from "../src/lib/open-research";
import { bindResearchedPlaces } from "../src/lib/route-quality";
import { resolveRoutePlaces } from "../src/lib/resolve-route-places";
import { examples } from "../src/lib/examples";
it.skipIf(!process.env.RUN_LIVE_MEDIA)(
  "three independently researched stops receive pins and licensed place/context photos",
  async () => {
    const research = await researchWikivoyage(
      ["Tokyo/Ueno"],
      new AbortController().signal,
    );
    await writeFile(
      ".local-chatgpt/ueno-public-catalog.json",
      JSON.stringify(research, null, 2),
    );
    const trip = structuredClone(examples[0]);
    trip.days = [trip.days[0]];
    trip.sources = research.sources;
    trip.visuals = { photos: [], places: [] };
    trip.placeGuides = [];
    const names = [/Saig[oō]/i, /Okina An/i, /^Shinobazu Pond$/i];
    trip.days[0].city = "Tokyo Ueno";
    trip.days[0].activities = names.map((name, i) => {
      const p = research.places!.find((p) => name.test(p.name))!;
      expect(p).toBeDefined();
      return {
        ...trip.days[0].activities[i],
        title: p.name,
        placeName: p.name,
        placeCity: "Tokyo",
        searchNames: [p.name],
        sourceIds: [p.sourceId],
      };
    });
    const located = bindResearchedPlaces(trip, research);
    expect(located.visuals?.places).toHaveLength(3);
    const result = await resolveRoutePlaces(located, trip.days[0].date);
    await writeFile(
      ".local-chatgpt/ueno-media-result.json",
      JSON.stringify(result, null, 2),
    );
    expect(result.visuals?.places).toHaveLength(3);
    expect(result.visuals?.photos).toHaveLength(3);
    expect(result.visuals?.photos.filter(p=>!p.contextual)).toHaveLength(2);
    expect(
      result.visuals?.photos.every((p) => p.credit && p.license && p.sourceUrl),
    ).toBe(true);
  },
  180000,
);
it.skipIf(!process.env.RUN_LIVE_MEDIA)(
  "public venue lookups return source-backed pins and licensed photos",
  async () => {
    const results = [];
    for (const name of [
      "Shinobazu Pond",
      "Okina An",
      "Saigō Takamori Statue",
    ]) {
      const pins = await findRoutePlace(name, "Tokyo", undefined, false);
      const photos = await findRoutePlace(name, "Tokyo", undefined, true);
      results.push({ name, pins, photos });
      console.log({
        name,
        pins: pins.map((p) => ({ title: p.title, url: p.sourceUrl })),
        photos: photos.flatMap((p) =>
          p.photo ? [{ title: p.photo.title, license: p.photo.license }] : [],
        ),
      });
      if (name === "Shinobazu Pond") {
        expect(pins.length).toBeGreaterThan(0);
        expect(photos.some((p) => p.photo)).toBe(true);
      }
    }
    await writeFile(
      ".local-chatgpt/media-probe.json",
      JSON.stringify(results, null, 2),
    );
  },
  180000,
);
