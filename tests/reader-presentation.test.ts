import { it, expect } from "vitest";
import { dayHeading, readerText } from "../src/lib/reader-text";
import { dayPlaces } from "../src/lib/guide-visuals";
import { tokyoExample } from "../src/lib/public-example";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Guidebook } from "../src/components/Guidebook";
import rawExample from "../src/lib/tokyo-example.json";

it("공개 예시 원문부터 존댓말과 짧은 제목을 사용한다", () => {
  expect(rawExample.days[1].activities[0].description).toContain("내립니다.");
  expect(JSON.stringify(rawExample.days[1])).not.toMatch(
    /(?:내린다|미확인이다|확인한다)\./,
  );
  expect(
    rawExample.days.every(
      (day) => day.title.length <= 38 && !day.title.includes("…"),
    ),
  ).toBe(true);
});
it("가이드북 표기는 간결하고 길찾기 제외 기준은 설명한다", () => {
  const html = renderToStaticMarkup(
    createElement(Guidebook, { trip: tokyoExample }),
  );
  expect(html.includes("현지 시간, 사용자 입력")).toBe(false);
  expect(html.includes("₩0 (추정)")).toBe(false);
  expect(html).toContain("이동·휴식 일정은 길찾기 경유지에서 제외");
  expect(html).toContain("2·3·4·7·8번");
});

it("실제 가이드북의 Fragment 내부 본문에도 존댓말을 적용한다", () => {
  const trip = structuredClone(tokyoExample);
  trip.days[1].activities[0].description =
    "아사쿠사역에서 내린다. 가격은 현장에서 확인한다.";
  const html = renderToStaticMarkup(createElement(Guidebook, { trip }));
  expect(html).toContain("아사쿠사역에서 내립니다.");
  expect(html).not.toContain("아사쿠사역에서 내린다.");
  expect(html).toContain("가격은 현장에서 확인합니다.");
});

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
