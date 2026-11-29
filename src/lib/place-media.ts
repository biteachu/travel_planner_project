import { photoSchema, placeSchema, type PlaceCandidate } from "./guide-visuals";
import { readLimitedBody } from "./request-body";
import { findOpenMapPlace } from "./open-map-places";
import {
  placeName,
  routeCities,
  routeSearchTerm,
  routeCandidate,
  distanceKm,
} from "./route-location";

/** Commons files can cover a named landmark even when it has no Wikipedia article. */
export async function findCommonsPlacePhoto(
  title: string,
  city: string,
  aliases: string[],
  point: { lat: number; lon: number },
  signal?: AbortSignal,
) {
  const normalized = (s: string) =>
    s
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const names = [...new Set([title, ...aliases])].slice(0, 3);
  for (const name of names) {
    const words = normalized(name)
      .split(" ")
      .filter((w) => w.length > 1);
    if (!words.length) continue;
    const raw = await wiki(
      "commons.wikimedia.org",
      {
        generator: "search",
        gsrsearch: `${normalized(name)} filetype:bitmap`,
        gsrnamespace: "6",
        gsrlimit: "5",
        prop: "coordinates",
      },
      signal,
    );
    for (const page of raw.query?.pages || []) {
      const fileTitle = normalized(page.title || "");
      if (!words.every((w) => fileTitle.includes(w))) continue;
      const nearby = page.coordinates?.some(
        (c: { lat: number; lon: number }) => distanceKm(c, point) < 1,
      );
      const cityInName = normalized(city)
        .split(" ")
        .filter((w) => w.length > 1)
        .some((w) => fileTitle.includes(w));
      if (!nearby && !cityInName) continue;
      const photo = await commonsPhoto(
        page.title.replace(/^File:/, ""),
        city,
        title,
        signal,
      );
      if (photo) return photo;
    }
  }
  return undefined;
}

export async function findRoutePlace(
  title: string,
  city: string,
  signal?: AbortSignal,
  photos = false,
  aliases: string[] = [],
): Promise<PlaceCandidate[]> {
  const cities = routeCities(city);
  const centers: PlaceCandidate[] = [];
  const candidates: PlaceCandidate[] = [];
  for (const name of cities) {
    let center: PlaceCandidate | undefined;
    // "Tokyo Ueno" is a city plus district, not a canonical city article.
    // Try progressively shorter prefixes, accepting only exact article names.
    const words = name.split(/\s+/);
    for (let n = words.length; n >= Math.max(1, words.length - 2); n--) {
      const search = words.slice(0, n).join(" ");
      const matches = await findPlaces(search, search, signal, false);
      center = matches.find(
        (p) =>
          placeName(p.title).replace(/[시市도都]$/, "") ===
          placeName(search).replace(/[시市도都]$/, ""),
      );
      if (center) break;
    }
    if (!center) continue;
    centers.push(center);
    candidates.push(
      ...(await findPlaces(
        `${name} ${routeSearchTerm(title)}`,
        name,
        signal,
        false,
      )),
    );
  }
  if (!centers.length) return [];
  // Local businesses and station entrances often have no Wikipedia article.
  // Search exact local names in OSM before falling back to article coordinates.
  if (!photos) {
    const openMap = await findOpenMapPlace(
      title,
      aliases,
      centers,
      signal,
    ).catch(() => {
      signal?.throwIfAborted();
      return undefined;
    });
    if (openMap) return [openMap];
  }
  let match = routeCandidate(title, candidates, centers);
  async function attachPhoto(candidate: PlaceCandidate) {
    const exact = await findPlaces(candidate.title, city, signal, true);
    const matched = exact.find((p) => p.sourceUrl === candidate.sourceUrl);
    return matched?.photo ? { ...candidate, photo: matched.photo } : undefined;
  }
  if (match && !photos) return [match];
  if (match && photos) {
    const photographed = await attachPhoto(match);
    if (photographed) return [photographed];
  }
  // Search each explicit canonical name in its own language. Prefixing an
  // English name with a Korean city would incorrectly force the Korean wiki.
  const names = [...new Set([title, ...aliases])];
  // A station article may cover the whole interchange. Keep that distinction
  // visible rather than claiming an exact platform or entrance.
  const stationNames = names
    .filter((n) => /^(JR\s*|JR(?=[一-龯])|Tokyo Metro\s+|東京メトロ)/i.test(n))
    .map((n) => n.replace(/^(JR\s*|Tokyo Metro\s+|東京メトロ)/i, ""));
  for (const alias of [...new Set([...names, ...stationNames])].slice(0, 7)) {
    const found = await findPlaces(alias, city, signal, false);
    const candidate = routeCandidate(alias, found, centers);
    if (!candidate) continue;
    match ??= candidate;
    if (!photos)
      return [
        {
          ...candidate,
          reference: stationNames.includes(alias),
          ...(stationNames.includes(alias)
            ? {
                locationNote:
                  "역 전체의 기준 좌표 · 실제 승강장과 출입구는 현장에서 확인해 주세요.",
              }
            : {}),
        },
      ];
    const photographed = await attachPhoto(candidate);
    if (photographed) return [photographed];
  }
  return match ? [match] : [];
}
const headers = {
  "User-Agent":
    "TravelPlannerProject/0.2 (https://github.com/biteachu/travel_planner_project)",
};
async function wiki(
  host: string,
  params: Record<string, string>,
  signal?: AbortSignal,
) {
  const url = new URL(`https://${host}/w/api.php`);
  url.search = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    ...params,
  }).toString();
  const response = await fetch(url, {
    headers,
    next: { revalidate: 86400 },
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
      : AbortSignal.timeout(15000),
    redirect: "error",
  });
  if (!response.ok)
    throw new Error("공개 여행 사진·위치 자료에 연결하지 못했습니다.");
  return JSON.parse(await readLimitedBody(response, 500000));
}
const clean = (value = "") =>
  value
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .trim();
export async function commonsPhoto(
  file: string,
  city: string,
  title: string,
  signal?: AbortSignal,
) {
  const raw = await wiki(
    "commons.wikimedia.org",
    {
      prop: "imageinfo",
      titles: `File:${file}`,
      iiprop: "url|extmetadata",
      iiurlwidth: "1000",
    },
    signal,
  );
  const info = raw.query?.pages?.[0]?.imageinfo?.[0];
  const meta = info?.extmetadata;
  const license = clean(meta?.LicenseShortName?.value);
  if (
    !info ||
    (!meta?.LicenseUrl?.value && license !== "Public domain") ||
    !/^(CC BY(?:-SA)? [234]\.0|CC0(?: 1\.0)?|Public domain)$/.test(license)
  )
    return undefined;
  const result = photoSchema.safeParse({
    city,
    title,
    file,
    url: info.thumburl || info.url,
    sourceUrl: info.descriptionurl,
    credit: clean(meta?.Artist?.value),
    license,
    licenseUrl: (
      meta?.LicenseUrl?.value ||
      "https://creativecommons.org/publicdomain/mark/1.0/"
    ).replace(/^http:/, "https:"),
  });
  return result.success && result.data.credit ? result.data : undefined;
}
export async function findPlaces(
  query: string,
  city: string,
  signal?: AbortSignal,
  photos = true,
): Promise<PlaceCandidate[]> {
  const languages = /[가-힣]/.test(query)
    ? ["ko"]
    : /[ぁ-ゖァ-ヺ]/.test(query)
      ? ["ja"]
      : /[一-龯]/.test(query)
        ? ["ja", "zh"]
        : ["en"];
  const results = await Promise.all(
    languages.map((language) =>
      wiki(
        `${language}.wikipedia.org`,
        {
          generator: "search",
          gsrsearch: query,
          gsrlimit: "5",
          gsrnamespace: "0",
          prop: "coordinates|pageimages|info|pageprops",
          inprop: "url",
          piprop: "name",
          pilicense: "free",
          ppprop: "disambiguation",
        },
        signal,
      ),
    ),
  );
  const pages = results
    .flatMap((raw) => raw.query?.pages || [])
    .filter(
      (p: {
        coordinates?: unknown[];
        pageprops?: { disambiguation?: unknown };
      }) => p.coordinates?.length && p.pageprops?.disambiguation === undefined,
    )
    .sort((a: { index: number }, b: { index: number }) => a.index - b.index);
  const candidates: PlaceCandidate[] = [];
  for (const page of pages.slice(0, 3)) {
    const c = page.coordinates[0];
    if (c.globe !== "earth" || Math.abs(c.lat) > 85) continue;
    let photo;
    if (photos && page.pageimage)
      photo = await commonsPhoto(
        page.pageimage,
        city,
        page.title,
        signal,
      ).catch(() => undefined);
    const candidate = placeSchema
      .omit({ activityId: true, activityTitle: true, city: true })
      .safeParse({
        title: page.title,
        lat: c.lat,
        lon: c.lon,
        sourceUrl: page.fullurl,
      });
    if (candidate.success) candidates.push({ ...candidate.data, photo });
  }
  return candidates;
}
