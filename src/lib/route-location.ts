import type { PlaceCandidate } from "./guide-visuals";
export const placeName = (value: string) =>
  value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/\([^)]*\)/g, "")
    .replace(/[\s·]/g, "")
    .trim();
export function routeSearchTerm(title: string) {
  // Prefer a named station to the surrounding narrative, hotel or meal activity.
  const station = title.match(
    /([가-힣A-Za-z0-9]+역)(?=\s|에서|으로|까지|을|의|$)/,
  );
  if (station) return station[1];
  const airport = title.match(
    /([가-힣A-Za-z]+(?:\s*국제)?공항)(?=\s|에서|으로|까지|을|의|$)/,
  );
  if (airport) return airport[1];
  return title
    .split(/에서|\s+(?:주변|고가|골목|체크인|방문|관람|산책)/)[0]
    .trim()
    .slice(0, 80);
}
export function routeCities(city: string) {
  return city
    .replace(/\([^)]*\)/g, "")
    .split(/[·→,]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);
}
export function distanceKm(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
) {
  const rad = Math.PI / 180;
  const x =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(Math.max(0, 1 - x)));
}
export function routeCandidate(
  title: string,
  candidates: PlaceCandidate[],
  centers: PlaceCandidate[],
) {
  const normalize = (name: string) =>
    placeName(name).replace(/국제(?=공항(?:역)?$)/, "");
  const term = normalize(routeSearchTerm(title));
  if (term.length < 3 || !centers.length) return undefined;
  // A city-wide or homonymous result must not silently become the activity location.
  const matches = candidates
    .filter(
      (p) =>
        (normalize(p.title) === term ||
          normalize(p.title.split(",")[0]) === term) &&
        centers.some(
          (c) =>
            distanceKm(p, c) <
            (/공항(?:역)?$|airport(?:station)?$/i.test(term) ? 100 : 25),
        ),
    )
    .sort(
      (a, b) =>
        Math.min(...centers.map((c) => distanceKm(a, c))) -
        Math.min(...centers.map((c) => distanceKm(b, c))),
    );
  const exact = matches.find(
    (p) => !/[（(]/.test(p.title) || p.title === title,
  );
  if (exact) return exact;
  // Parenthetical station operators cannot be discarded when multiple nearby
  // namesakes remain. A single geographically verified result is acceptable.
  return matches.length === 1 ? matches[0] : undefined;
}
