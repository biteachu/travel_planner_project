import { it, expect } from "vitest";
import { dayHeading, readerText } from "../src/lib/reader-text";
import { dayPlaces } from "../src/lib/guide-visuals";
import { tokyoExample } from "../src/lib/public-example";

it("독자용 문체를 정리하되 조건과 시간을 보존한다", () => {
  expect(readerText("16:45에 종료한다. 시간이 있다면 이동한다.")).toBe(
    "16:45에 종료합니다. 시간이 있다면 이동합니다.",
  );
});
it("긴 제목의 시간표는 본문용 원문에 남기고 제목은 짧게 표시한다", () => {
  expect(
    dayHeading(
      "야나카 골목과 상점가 산책 → 도쿄국립박물관 16:45 퇴관 → 18:00 JR 우에노역 종료",
    ),
  ).toBe("야나카 골목과 상점가 산책");
});
it("지도 표시명은 한국어 일정과 연결하고 좌표 출처를 보존한다", () => {
  for (let i = 0; i < tokyoExample.days.length; i++) {
    const points = dayPlaces(tokyoExample, i);
    expect(points.length).toBeGreaterThan(0);
    for (const point of points) {
      expect(point.title).toMatch(/[가-힣]/);
      expect(point.sourceUrl).toMatch(/^https:/);
      expect(tokyoExample.days[i].activities[point.number - 1].id).toBe(
        point.activityId,
      );
    }
  }
});
