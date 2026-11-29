import { placeSchema, type PlaceCandidate } from "./guide-visuals";
import { distanceKm } from "./route-location";
import { readLimitedBody } from "./request-body";

type Feature = {
  properties: Record<string, string | number>;
  geometry: { type: string; coordinates: number[] };
};
const normalized = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s・·'’‐-]/g, "");
// Names stay literal; no model-generated coordinates or fuzzy first-result match.
export function mapSearchNames(title: string, aliases: string[]) {
  const names = [...new Set([...aliases, title])];
  return [
    ...new Set(
      names.flatMap((n) => [
        n,
        ...(/\s+[^\s]+店$/.test(n) ? [n.replace(/\s+[^\s]+店$/, "")] : []),
        ...(/商店街$/.test(n) ? [n.replace(/商店街$/, "")] : []),
        ...(/横$/.test(n) ? [n + "通り"] : []),
      ]),
    ),
  ].slice(0, 8);
}

export function matchOpenMapPlace(
  title: string,
  aliases: string[],
  centers: PlaceCandidate[],
  features: Feature[],
) {
  const names = mapSearchNames(title, aliases);
  const accepted = new Set(names.map(normalized));
  const station = /station|駅|역$/i.test([title, ...aliases].join(" "));
  const street = /商店街|横$|ginza|market|shopping street/i.test(
    [title, ...aliases].join(" "),
  );
  const branches = [title, ...aliases].flatMap(
    (n) => n.match(/\s+([^\s]+)店$/)?.[1] || [],
  );
  const matches = features.flatMap((f) => {
    const p = f.properties;
    if (!p || f.geometry?.type !== "Point") return [];
    const [lon, lat] = f.geometry.coordinates;
    const name = String(p.name || "");
    if (!name || !accepted.has(normalized(name))) return [];
    if (!centers.some((c) => distanceKm({ lat, lon }, c) < 25)) return [];
    if (
      station &&
      !(
        p.osm_key === "railway" &&
        ["station", "halt", "subway_entrance"].includes(String(p.osm_value))
      )
    )
      return [];
    // A clock, bicycle rental or restaurant sharing a market/station name is not it.
    if (street && !["highway", "landuse", "place"].includes(String(p.osm_key)))
      return [];
    if (
      ["clock", "bicycle_rental", "vending_machine"].includes(
        String(p.osm_value),
      )
    )
      return [];
    const address = [p.locality, p.district, p.city, p.street].join(" ");
    if (
      branches.length &&
      !branches.some(
        (b) =>
          normalized(name).includes(normalized(b)) ||
          normalized(address).includes(normalized(b)),
      )
    )
      return [];
    const type = (
      { N: "node", W: "way", R: "relation" } as Record<string, string>
    )[String(p.osm_type)];
    if (!type || !Number.isSafeInteger(p.osm_id) || Number(p.osm_id) <= 0)
      return [];
    const result = placeSchema
      .omit({ activityId: true, activityTitle: true, city: true })
      .safeParse({
        title: name,
        lat,
        lon,
        sourceUrl: `https://www.openstreetmap.org/${type}/${p.osm_id}`,
        reference: station || street,
        locationNote: `${station ? "역·출입구 기준 지점" : street ? "상점가·산책로의 기준 지점" : "장소 이름과 방문 지역을 대조한 좌표"} · © OpenStreetMap contributors (ODbL)`,
      });
    return result.success ? [result.data] : [];
  });
  const unique = [...new Map(matches.map((m) => [m.sourceUrl, m])).values()];
  // Several entrances to one station/street are fine only within 150 metres.
  if (
    unique.length > 1 &&
    ((!station && !street) ||
      unique.some((m) => distanceKm(m, unique[0]) > 0.15))
  )
    return undefined;
  return unique[0];
}

const cache = new Map<string, { until: number; features: Feature[] }>();
let queue: Promise<unknown> = Promise.resolve();
async function search(
  name: string,
  center: PlaceCandidate,
  signal?: AbortSignal,
): Promise<Feature[]> {
  const url = new URL("https://photon.komoot.io/api/");
  url.search = new URLSearchParams({
    q: name,
    lat: String(center.lat),
    lon: String(center.lon),
    limit: "8",
    lang: "default",
  }).toString();
  const key = url.toString();
  const cached = cache.get(key);
  if (cached && cached.until > Date.now()) return cached.features;
  const work = queue
    .catch(() => {})
    .then(async () => {
      signal?.throwIfAborted();
      const cached = cache.get(key);
      if (cached && cached.until > Date.now()) return cached.features;
      const response = await fetch(url, {
        headers: {
          "User-Agent":
            "TravelPlannerProject/0.2 (https://github.com/biteachu/travel_planner_project)",
        },
        next: { revalidate: 86400 },
        redirect: "error",
        signal: signal
          ? AbortSignal.any([signal, AbortSignal.timeout(8000)])
          : AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error("OPEN_MAP_UNAVAILABLE");
      const data = JSON.parse(await readLimitedBody(response, 150000));
      const features = Array.isArray(data.features)
        ? data.features.slice(0, 8)
        : [];
      if (cache.size >= 500) cache.delete(cache.keys().next().value!);
      cache.set(key, { until: Date.now() + 86400000, features });
      return features;
    });
  // Serialize this instance's requests and avoid bursts to the public service.
  queue = work
    .catch(() => {})
    .then(() => new Promise((r) => setTimeout(r, 500)));
  return work;
}

export async function findOpenMapPlace(
  title: string,
  aliases: string[],
  centers: PlaceCandidate[],
  signal?: AbortSignal,
) {
  const center = centers[0];
  if (!center) return undefined;
  for (const name of mapSearchNames(title, aliases)) {
    try {
      const features = await search(name, center, signal);
      const match = matchOpenMapPlace(title, aliases, centers, features);
      if (match) return match;
    } catch {
      signal?.throwIfAborted();
      // A provider outage is not a reason to repeatedly call it for every alias.
      break;
    }
  }
  return undefined;
}
