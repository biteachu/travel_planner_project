import { describe, it, expect } from "vitest";
import { examples } from "../src/lib/examples";
import {
  briefErrors,
  briefStep,
  briefWarnings,
} from "../src/lib/brief-validation";

describe("단계별 여행 입력", () => {
  it("공백 국가와 빈 날짜를 각 항목의 한국어 오류로 반환한다", () => {
    const errors = briefErrors({
      ...examples[0].brief,
      country: "  ",
      startDate: "",
      endDate: "",
    });
    expect(errors.country).toBe("여행할 나라를 입력해 주세요.");
    expect(errors.startDate).toMatch(/시작일/);
    expect(errors.endDate).toMatch(/종료일/);
    expect(briefStep("country")).toBe(0);
  });
  it("인원보다 많은 객실은 차단하고 과거 날짜는 경고만 한다", () => {
    const brief = {
      ...examples[0].brief,
      people: 1,
      rooms: 5,
      startDate: "2020-01-01",
      endDate: "2020-01-03",
    };
    expect(briefErrors(brief).rooms).toMatch(/인원/);
    expect(briefWarnings(brief, "2026-11-29").startDate).toMatch(/과거/);
    expect(briefErrors({ ...brief, rooms: 1 })).toEqual({});
    expect(briefWarnings(brief, "2020-01-01")).toEqual({});
  });
  it("역전 날짜와 예산 오류가 해당 단계에 속한다", () => {
    const errors = briefErrors({
      ...examples[0].brief,
      startDate: "2027-01-03",
      endDate: "2027-01-01",
      budget: 0,
    });
    expect(errors.endDate).toMatch(/종료일/);
    expect(errors.budget).toMatch(/예산/);
    expect(briefStep("budget")).toBe(2);
  });
});
