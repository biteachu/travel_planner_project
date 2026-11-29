import { briefSchema, type Brief } from "./trip";

export function briefStep(field: string) {
  if (
    ["country", "cities", "startDate", "endDate", "people", "rooms"].includes(
      field,
    )
  )
    return 0;
  if (["interests", "preferences", "avoid", "pace"].includes(field)) return 1;
  return 2;
}
const messages: Record<string, string> = {
  country: "여행할 나라를 1~100자로 입력해 주세요.",
  cities: "도시는 5,000자 이내로 입력해 주세요.",
  startDate: "여행 시작일을 올바르게 입력해 주세요.",
  endDate: "여행 종료일을 올바르게 입력해 주세요.",
  people: "인원은 1~30명 사이의 정수로 입력해 주세요.",
  rooms: "객실 수는 1~20개 사이의 정수로 입력해 주세요.",
  budget: "예산은 0보다 크고 10억 이하인 금액으로 입력해 주세요.",
  firstDayStart: "활동 시작 시간을 올바르게 입력해 주세요.",
  lastDayEnd: "활동 종료 시간을 올바르게 입력해 주세요.",
  fixedEvents: "확정 일정의 날짜·시간·이름을 확인해 주세요.",
};
export function briefErrors(brief: Brief): Record<string, string> {
  const result = briefSchema.safeParse(brief);
  if (result.success) return {};
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "fixedEvents");
    errors[key] ??=
      issue.code === "custom" && /[가-힣]/.test(issue.message)
        ? issue.message
        : (messages[key] ??
          "입력 내용을 확인해 주세요. 글은 5,000자 이내로 작성해 주세요.");
  }
  return errors;
}
