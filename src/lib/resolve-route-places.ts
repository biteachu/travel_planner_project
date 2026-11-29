import type { Trip } from "./trip";
import { findRoutePlace, findCommonsPlacePhoto } from "./place-media";
import { distanceKm } from "./route-location";
import { routeTargets } from "./route-targets";
import { activityPhoto, photoSchema, placeSchema } from "./guide-visuals";

/** One bounded day at a time, shared by both AI providers and existing books. */
export async function resolveRoutePlaces<
  T extends Pick<Trip, "days" | "visuals" | "placeGuides">,
>(trip: T, date: string, signal?: AbortSignal): Promise<T> {
  const index = trip.days.findIndex((d) => d.date === date);
  if (index < 0) throw new Error("INVALID_ROUTE_DATE");
  const day = trip.days[index];
  const places = [...(trip.visuals?.places || [])];
  const photos = [...(trip.visuals?.photos || [])];
  const deadline = AbortSignal.timeout(100000);
  const combined = signal ? AbortSignal.any([signal, deadline]) : deadline;
  const targets = routeTargets(trip, index, true);
  // Resolve pins before photos: a failed image lookup must never discard a pin.
  for (const target of targets) {
    if (
      places.some(
        (p) =>
          p.activityId === target.activity.id &&
          p.activityTitle === target.activity.title &&
          p.city === day.city,
      )
    )
      continue;
    try {
      const match = (
        await findRoutePlace(
          target.query,
          target.city,
          AbortSignal.any([combined, AbortSignal.timeout(15000)]),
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
  const cache = new Map<string, Awaited<ReturnType<typeof findRoutePlace>>>();
  for (const target of targets) {
    if (
      target.activity.kind === "이동" ||
      (activityPhoto(
        trip,
        target.activity.id,
        target.activity.title,
        day.city,
      ) &&
        !activityPhoto(
          trip,
          target.activity.id,
          target.activity.title,
          day.city,
        )?.contextual)
    )
      continue;
    try {
      const key = `${target.city}:${target.query}:${target.aliases.join()}`;
      let matches = cache.get(key);
      if (!matches) {
        matches = await findRoutePlace(
          target.query,
          target.city,
          AbortSignal.any([combined, AbortSignal.timeout(15000)]),
          true,
          target.aliases,
        );
        cache.set(key, matches);
      }
      const point = places.find((p) => p.activityId === target.activity.id);
      const found =
        matches.find((m) => m.photo)?.photo ||
        (point
          ? await findCommonsPlacePhoto(
              target.query,
              target.city,
              target.aliases,
              point,
              AbortSignal.any([combined, AbortSignal.timeout(12000)]),
            )
          : undefined);
      if (!found) continue;
      const photo = photoSchema.parse({
        ...found,
        activityId: target.activity.id,
        activityTitle: target.activity.title,
        city: day.city,
      });
      const old = photos.findIndex((p) => p.activityId === photo.activityId);
      if (old >= 0) photos[old] = photo;
      else photos.push(photo);
    } catch {
      signal?.throwIfAborted();
      if (deadline.aborted) break;
    }
  }
  // A nearby landscape is explicitly contextual, never a photo of the restaurant/hotel itself.
  for (const target of targets) {
    if (
      target.activity.kind === "이동" ||
      photos.some(
        (p) =>
          p.activityId === target.activity.id &&
          p.activityTitle === target.activity.title,
      )
    )
      continue;
    const point = places.find((p) => p.activityId === target.activity.id);
    if (!point) continue;
    const nearby = photos
      .filter((p) => !p.contextual && p.activityId)
      .map((photo) => ({
        photo,
        point: places.find((p) => p.activityId === photo.activityId),
      }))
      .filter((pair) => pair.point && distanceKm(point, pair.point) < 1)
      .sort(
        (a, b) => distanceKm(point, a.point!) - distanceKm(point, b.point!),
      )[0];
    if (nearby)
      photos.push({
        ...nearby.photo,
        activityId: target.activity.id,
        activityTitle: target.activity.title,
        city: day.city,
        contextual: true,
        title:
          `주변 풍경 · ${nearby.photo.title} (해당 장소의 사진 아님)`.slice(
            0,
            300,
          ),
      });
  }
  return {
    ...trip,
    visuals: {
      photos: photos.slice(0, 120),
      places: places.slice(0, 300),
    },
  };
}
