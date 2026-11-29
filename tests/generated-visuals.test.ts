import { expect, it, vi } from "vitest";
const lookup = vi.hoisted(() => vi.fn());
vi.mock("../src/lib/place-media", () => ({ findRoutePlace: lookup, findCommonsPlacePhoto: vi.fn().mockResolvedValue(undefined) }));
import { resolveRoutePlaces } from "../src/lib/resolve-route-places";
import { examples } from "../src/lib/examples";
it("fills photos for already pinned activities before returning the generated book", async () => {
  const trip = structuredClone(examples[0]);
  const day = trip.days[0];
  day.activities = day.activities.slice(0, 1);
  const a = day.activities[0];
  a.placeName = "Park";
  a.placeCity = "Tokyo";
  trip.visuals = {
    photos: [],
    places: [
      {
        activityId: a.id,
        activityTitle: a.title,
        city: day.city,
        title: "Park",
        lat: 35,
        lon: 139,
        sourceUrl: "https://en.wikipedia.org/wiki/Park",
      },
    ],
  };
  const photo = {
    city: "Tokyo",
    title: "Park",
    file: "Park.jpg",
    url: "https://upload.wikimedia.org/Park.jpg",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Park.jpg",
    credit: "Author",
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  };
  lookup.mockResolvedValue([
    {
      title: "Park",
      lat: 35,
      lon: 139,
      sourceUrl: "https://en.wikipedia.org/wiki/Park",
      photo,
    },
  ]);
  const result = await resolveRoutePlaces(trip, day.date);
  expect(result.visuals?.photos[0]).toMatchObject({
    activityId: a.id,
    activityTitle: a.title,
    city: day.city,
    credit: "Author",
  });
  expect(result.visuals?.places).toEqual(trip.visuals.places);
});
it("photo failures never discard a successfully resolved coordinate", async()=>{
  const trip=structuredClone(examples[0]);
  trip.days[0].activities=trip.days[0].activities.slice(0,1);
  trip.visuals={photos:[],places:[]};
  lookup.mockImplementation(async(_q,_c,_s,photos)=>{if(photos)throw new Error("image offline");return [{title:"Park",lat:35,lon:139,sourceUrl:"https://en.wikipedia.org/wiki/Park"}];});
  const result=await resolveRoutePlaces(trip,trip.days[0].date);
  expect(result.visuals?.places).toHaveLength(1);
  expect(result.visuals?.photos).toHaveLength(0);
});
