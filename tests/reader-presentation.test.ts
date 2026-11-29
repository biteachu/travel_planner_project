import { it, expect } from "vitest";
import { dayHeading, readerText } from "../src/lib/reader-text";
import { dayPlaces } from "../src/lib/guide-visuals";
import { tokyoExample } from "../src/lib/public-example";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Guidebook } from "../src/components/Guidebook";
import rawExample from "../src/lib/tokyo-example.json";
import { directionsLinks } from "../src/lib/guide-visuals";

it("공개 예시의 표지·활동·장소 사진 설명과 대체 텍스트는 한국어이며 출처는 보존한다", () => {
  const html = renderToStaticMarkup(createElement(Guidebook, { trip: tokyoExample }));
  const captions = [...html.matchAll(/<figcaption>([\s\S]*?)<\/figcaption>/g)].map((m) => m[1]);
  expect(captions.length).toBeGreaterThan(3);
  expect(captions.join(" ")).not.toMatch(/Shinobazu Pond|Kaminarimon|Tokyo National Museum/);
  for (const title of ["시노바즈 연못", "가미나리몬", "도쿄국립박물관"]) {
    expect(captions.join(" ")).toContain(title);
    expect(html).toContain(`alt="${title}"`);
  }
  for (const photo of rawExample.visuals.photos) {
    expect(photo.title).toMatch(/[가-힣]/);
    expect(html).toContain(photo.sourceUrl);
    expect(html).toContain(photo.credit);
    expect(html).toContain(photo.licenseUrl);
  }
});

it("상세 안내는 본문을 중복하지 않고 공개 장소 해설은 완성된 내용만 표시한다", () => {
  const html = renderToStaticMarkup(
    createElement(Guidebook, { trip: tokyoExample }),
  );
  const description = tokyoExample.days[0].activities[1].description;
  expect(html.split(description).length - 1).toBe(1);
  expect(html.includes("이 장소의 사진을 아직 연결하지 못했습니다")).toBe(
    false,
  );
  expect(html.includes("역사적 배경을 뒷받침하는 자료는 아직 부족합니다")).toBe(
    false,
  );
  expect(rawExample.placeGuides.every((g) => /[가-힣]/.test(g.name))).toBe(
    true,
  );
});
it("카페 휴식은 경유하고 같은 숙소에서 쉬는 일정은 제외한다", () => {
  expect(directionsLinks(tokyoExample, 1)[0].label).toContain("2·3·4·5·7번");
  const trip = structuredClone(tokyoExample);
  trip.days[1].activities[4].placeName = trip.days[1].activities[7].placeName;
  expect(
    directionsLinks(trip, 1)
      .map((l) => l.label)
      .join(" "),
  ).not.toMatch(/·5(?:·|번)/);
});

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
  expect(html).toContain("별도 방문지가 없는 휴식·숙소 내 휴식은 제외");
  expect(html).toContain("2·3·4·5·7번");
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
