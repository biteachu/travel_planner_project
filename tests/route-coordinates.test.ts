import { expect, test } from "vitest";
import { routeCoordinates } from "../src/lib/route-coordinates";
test("date-line routes fit nearby stops instead of the whole world", () => {
  expect(
    routeCoordinates([
      { lon: 179, lat: 1 },
      { lon: -179, lat: 2 },
      { lon: 178, lat: 3 },
    ]),
  ).toEqual([
    [179, 1],
    [181, 2],
    [178, 3],
  ]);
  expect(
    routeCoordinates([
      { lon: -179, lat: 1 },
      { lon: 179, lat: 2 },
    ]),
  ).toEqual([
    [-179, 1],
    [-181, 2],
  ]);
});
test("empty, single and duplicate stops retain their order", () => {
  expect(routeCoordinates([])).toEqual([]);
  expect(
    routeCoordinates([
      { lon: 135, lat: 34 },
      { lon: 135, lat: 34 },
    ]),
  ).toEqual([
    [135, 34],
    [135, 34],
  ]);
});
