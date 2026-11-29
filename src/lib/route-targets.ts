import type { Trip } from "./trip";
import { dayPlaces } from "./guide-visuals";
import { routeSearchTerm } from "./route-location";

/** Keep display numbering, but resolve missing stops independently of kind. */
export function routeTargets(
  trip: Pick<Trip, "days" | "visuals" | "placeGuides">,
  index: number,
  includeLinked = false,
) {
  const day = trip.days[index];
  const linked = new Set(dayPlaces(trip, index).map((p) => p.activityId));
  return day.activities
    .filter((a) => includeLinked || !linked.has(a.id))
    .map((activity) => {
      const guide = trip.placeGuides?.find(
        (g) =>
          g.activityId === activity.id && g.activityTitle === activity.title,
      );
      const canonical = activity.placeName || guide?.name;
      // Legacy books store names inside prose. For a transfer, use its final
      // explicitly named station, never a guessed hotel/restaurant address.
      const stations = [
        ...activity.transport.matchAll(
          /([가-힣A-Za-z0-9]+역)(?=\s|에서|으로|까지|을|의|[→.,]|$)/g,
        ),
      ].filter((match) => !["지역", "구역", "권역"].includes(match[1]));
      const transferStop =
        activity.kind === "이동" ? stations.at(-1)?.[1] : undefined;
      const query = (
        canonical ||
        transferStop ||
        routeSearchTerm(activity.title)
      ).slice(0, 250);
      // Older books sometimes only retain the local name in prose, e.g.
      // 후나오카 온천(船岡温泉). Reuse that explicit name, never translate it.
      const localName = trip.days
        .flatMap((d) => d.activities)
        .flatMap((a) => {
          const nameAt = a.description.indexOf(query);
          if (nameAt < 0) return [];
          const name = a.description
            .slice(nameAt + query.length)
            .match(/^\s*\(([一-龯ぁ-ゖァ-ヺー\s]{2,80})\)/)?.[1];
          return name ? [name] : [];
        })[0];
      return {
        activity,
        query,
        reference: !canonical,
        city: activity.placeCity || guide?.placeCity || day.city,
        aliases: [
          ...new Set([
            ...(activity.searchNames || []),
            ...(guide?.searchNames || []),
            ...(localName ? [localName] : []),
            ...(!canonical && stations.length ? [stations.at(-1)![1]] : []),
          ]),
        ].slice(0, 3),
      };
    });
}
