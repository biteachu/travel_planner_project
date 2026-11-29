import { it, expect } from "vitest";
import { readFile, writeFile } from "node:fs/promises";
import { resolveRoutePlaces } from "../src/lib/resolve-route-places";
import { tripSchema } from "../src/lib/trip";
import { dayPlaces } from "../src/lib/guide-visuals";

it.skipIf(!process.env.RUN_LIVE_ROUTE)(
  "private generated book: resolve every missing activity using live public sources",
  async () => {
    const path = process.env.ROUTE_BOOK_PATH!;
    let trip = tripSchema.parse(JSON.parse(await readFile(path, "utf8")));
    const before = trip.days.map((_, i) => dayPlaces(trip, i).length);
    for (const day of trip.days) {
      trip = await resolveRoutePlaces(trip, day.date);
      console.log(
        day.date,
        dayPlaces(trip, trip.days.indexOf(day)).map(
          (p) => `${p.number}:${p.title}`,
        ),
      );
    }
    const after = trip.days.map((_, i) => dayPlaces(trip, i).length);
    await writeFile(
      path.replace(/\.json$/, ".resolved.json"),
      JSON.stringify(trip, null, 2),
    );
    console.log({
      before,
      after,
      missing: trip.days.flatMap((d, i) =>
        d.activities
          .filter((a) => !dayPlaces(trip, i).some((p) => p.activityId === a.id))
          .map((a) => a.placeName),
      ),
    });
    expect(after).toEqual(trip.days.map((d) => d.activities.length));
  },
  360000,
);
