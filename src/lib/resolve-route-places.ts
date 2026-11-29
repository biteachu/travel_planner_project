import type { Trip } from "./trip";
import { findRoutePlace } from "./place-media";
import { routeTargets } from "./route-targets";
import { placeSchema } from "./guide-visuals";

/** One bounded day at a time, shared by both AI providers and existing books. */
export async function resolveRoutePlaces(
  trip: Trip,
  date: string,
  signal?: AbortSignal,
): Promise<Trip> {
  const index = trip.days.findIndex((d) => d.date === date);
  if (index < 0) throw new Error("INVALID_ROUTE_DATE");
  const day = trip.days[index];
  const places = [...(trip.visuals?.places || [])];
  const deadline = AbortSignal.timeout(100000);
  const combined = signal ? AbortSignal.any([signal, deadline]) : deadline;
  for (const target of routeTargets(trip, index)) {
    try {
      const match = (
        await findRoutePlace(
          target.query,
          target.city,
          combined,
          false,
          target.aliases,
        )
      )[0];
      if (!match) continue;
      const point = placeSchema.parse({
        ...match,
        activityId: target.activity.id,
        activityTitle: target.activity.title,
        city: day.city,
        reference: target.reference || match.reference,
        candidate: target.activity.venueCandidate === true,
      });
      const old = places.findIndex((p) => p.activityId === point.activityId);
      if (old >= 0) places[old] = point;
      else places.push(point);
    } catch {
      signal?.throwIfAborted();
      if (deadline.aborted) break;
    }
  }
  return {
    ...trip,
    visuals: {
      photos: trip.visuals?.photos || [],
      places: places.slice(0, 300),
    },
  };
}
