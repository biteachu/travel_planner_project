import { expect, it } from "vitest";
import { examples } from "../src/lib/examples";
import {
  guideContentIssues,
  reconcilePlaceGuides,
} from "../src/lib/guide-content";

function fixture() {
  const trip = structuredClone(examples[0]);
  const a = trip.days[0].activities[0];
  a.placeName = "Test Museum";
  trip.placeGuides = [
    {
      activityId: a.id,
      activityTitle: a.title,
      name: "Test Museum",
      introduction: "Introduction",
      background: "",
      highlights: ["Exhibit"],
      visitTip: "",
      sourceIds: [],
    },
  ];
  trip.recommendations = [];
  return trip;
}
it("keeps a same-place explanation when automatic repair changes the activity title", () => {
  const trip = fixture();
  trip.days[0].activities[0].title = "Revised museum visit";
  const fixed = reconcilePlaceGuides(trip);
  expect(fixed.placeGuides?.[0].activityTitle).toBe("Revised museum visit");
  expect(guideContentIssues(fixed)).toEqual([]);
  expect(trip.placeGuides?.[0].activityTitle).not.toBe("Revised museum visit");
});
it("does not attach the old explanation when the replacement is a different destination", () => {
  const trip = fixture();
  trip.days[0].activities[0].title = "Different visit";
  trip.days[0].activities[0].placeName = "Other Museum";
  trip.days[0].activities[0].searchNames = [];
  expect(reconcilePlaceGuides(trip).placeGuides).toEqual([]);
});
