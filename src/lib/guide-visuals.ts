import { z } from "zod";
import type { Trip } from "./trip";
const wikiUrl = z
  .string()
  .url()
  .max(2000)
  .refine((value) => {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      /(^|\.)wikipedia\.org$|^commons\.wikimedia\.org$/.test(url.hostname)
    );
  });
export const photoSchema = z.object({
  contextual: z.boolean().optional(),
  activityId: z.string().max(100).optional(),
  activityTitle: z.string().max(300).optional(),
  city: z.string().max(200),
  title: z.string().max(300),
  file: z.string().max(500),
  url: z
    .string()
    .url()
    .max(2000)
    .refine((value) => {
      const u = new URL(value);
      return (
        u.protocol === "https:" &&
        ["upload.wikimedia.org", "thumb.wikimedia.org"].includes(u.hostname)
      );
    }),
  sourceUrl: wikiUrl,
  credit: z.string().max(3000),
  license: z.string().max(100),
  licenseUrl: z
    .string()
    .url()
    .max(1000)
    .refine((value) => {
      const u = new URL(value);
      return (
        u.protocol === "https:" &&
        ["creativecommons.org", "commons.wikimedia.org"].includes(u.hostname)
      );
    }),
});
export const placeSchema = z.object({
  reference: z.boolean().optional(),
  candidate: z.boolean().optional(),
  locationNote: z.string().max(300).optional(),
  activityId: z.string().max(100),
  activityTitle: z.string().max(300),
  city: z.string().max(200),
  title: z.string().max(300),
  lat: z.number().min(-85).max(85),
  lon: z.number().min(-180).max(180),
  // Coordinates can also be checked against an official venue page or OSM.
  // This is a citation link, never a server-side fetch or an embedded image.
  sourceUrl: z
    .string()
    .url()
    .max(2000)
    .refine((value) => {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    }),
});
export const visualsSchema = z.object({
  photos: z.array(photoSchema).max(120),
  places: z.array(placeSchema).max(300),
});
export type GuidePhoto = z.infer<typeof photoSchema>;
export type GuidePlace = z.infer<typeof placeSchema>;
export type Visuals = z.infer<typeof visualsSchema>;
export type PlaceCandidate = {
  reference?: boolean;
  locationNote?: string;
  title: string;
  lat: number;
  lon: number;
  sourceUrl: string;
  photo?: GuidePhoto;
};
export function activityPhoto(
  trip: Pick<Trip, "visuals">,
  activityId: string,
  title: string,
  city: string,
) {
  return trip.visuals?.photos.find(
    (p) =>
      p.activityId === activityId &&
      p.activityTitle === title &&
      p.city === city,
  );
}
export function dayPlaces(
  trip: Pick<Trip, "days" | "visuals">,
  index: number,
  lodging = true,
) {
  const day = trip.days[index];
  return day.activities.flatMap((a, i) => {
    if (!lodging && a.kind === "숙박") return [];
    const place = trip.visuals?.places.find(
      (p) =>
        p.activityId === a.id &&
        p.activityTitle === a.title &&
        p.city === day.city,
    );
    return place
      ? [
          {
            ...place,
            title: /[가-힣]/.test(a.placeName || "")
              ? a.placeName!
              : /[가-힣]/.test(a.title)
                ? a.title
                : place.title,
            number: i + 1,
          },
        ]
      : [];
  });
}
export function directionsLinks(trip: Trip, index: number, lodging = true) {
  const day = trip.days[index];
  const stops = day.activities
    .map((activity, index) => ({ ...activity, number: index + 1 }))
    .filter((a) => {
      if ((!lodging && a.kind === "숙박") || a.kind === "이동") return false;
      if (a.kind !== "휴식") return true;
      const normalize = (name: string) => name.trim().toLocaleLowerCase();
      // A named cafe/park is a visit even when classified as rest. Rest at
      // an existing lodging is not a separate destination.
      const place = trip.visuals?.places.find(
        (p) =>
          p.activityId === a.id &&
          p.activityTitle === a.title &&
          p.city === day.city,
      );
      const name = a.placeName?.trim();
      const atLodging = trip.days.some((d) =>
        d.activities.some((stay) => {
          if (stay.kind !== "숙박") return false;
          if (
            name &&
            stay.placeName &&
            normalize(name) === normalize(stay.placeName)
          )
            return true;
          const stayPlace = trip.visuals?.places.find(
            (p) =>
              p.activityId === stay.id &&
              p.activityTitle === stay.title &&
              p.city === d.city,
          );
          return (
            !!place &&
            !!stayPlace &&
            place.lat === stayPlace.lat &&
            place.lon === stayPlace.lon
          );
        }),
      );
      return !atLodging && (!!name || (!!place && !place.reference));
    })
    .map((a) => {
      const point = trip.visuals?.places.find(
        (p) =>
          p.activityId === a.id &&
          p.activityTitle === a.title &&
          p.city === day.city,
      );
      return {
        number: a.number,
        query:
          point && !point.reference
            ? `${point.lat},${point.lon}`
            : `${trip.brief.country} ${a.placeCity || day.city} ${a.placeName || a.title}`,
      };
    });
  const links: { url: string; label: string }[] = [];
  // Mobile Maps URLs support at most three intermediate waypoints. Segments
  // overlap at their endpoint so no leg is silently dropped.
  for (let start = 0; start < stops.length - 1;) {
    let end = Math.min(start + 4, stops.length - 1);
    let url: URL;
    do {
      url = new URL("https://www.google.com/maps/dir/");
      url.search = new URLSearchParams({
        api: "1",
        hl: "ko",
        origin: stops[start].query,
        destination: stops[end].query,
        ...(end > start + 1
          ? {
              waypoints: stops
                .slice(start + 1, end)
                .map((stop) => stop.query)
                .join("|"),
            }
          : {}),
      }).toString();
      if (url.href.length <= 2048 || end === start + 1) break;
      end--;
    } while (true);
    if (url.href.length <= 2048)
      links.push({
        url: url.href,
        label: `Google Maps 길찾기 · ${stops
          .slice(start, end + 1)
          .map((stop) => stop.number)
          .join("·")}번`,
      });
    start = end;
  }
  return links;
}
export function compactText(value: string, limit = 110) {
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > limit ? text.slice(0, limit).trimEnd() + "…" : text;
}
