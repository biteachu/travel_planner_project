import { z } from "zod";
import { activitySchema, daySchema, fixedActivities, type Brief } from "./trip";

export const generatedDaySchema = daySchema.extend({
  activities: z
    .array(
      z.discriminatedUnion("locked", [
        activitySchema.extend({
          locked: z.literal(false),
          placeName: z.string().trim().min(1).max(200),
          placeCity: z.string().trim().min(1).max(100),
          searchNames: z.array(z.string().trim().min(1).max(200)).min(1).max(3),
          description: z.string().max(700),
          reason: z.string().max(500),
          transport: z.string().max(500),
          alternative: z.string().max(350),
        }),
        activitySchema.extend({ locked: z.literal(true) }),
      ]),
    )
    .min(1)
    .max(30),
});

/** Explicit numeric requests are hard requirements; prose preferences still go to the planner/reviewer. */
export function dayRequirements(brief: Brief, date: string) {
  const text = `${brief.preferences}\n${brief.additionalAnswers || ""}`;
  const scoped =
    brief.startDate === brief.endDate ||
    /매일|하루마다|하루에|each day|per day/i.test(text);
  const count = scoped
    ? [
        ...text.matchAll(
          /(\d{1,2})\s*개(?:의)?\s*활동|(?:activities|stops)\s*[:=]\s*(\d{1,2})/gi,
        ),
      ].at(-1)
    : undefined;
  const exact = count ? Number(count[1] || count[2]) : undefined;
  const kinds: { label: string; kind: string; count: number }[] = [];
  if (scoped)
    for (const m of text.matchAll(
      /(관광|점심|저녁|아침|식사|산책|휴식|숙박)\s*(\d{1,2})\s*(?:곳|개|회)/g,
    )) {
      kinds.push({
        label: m[1],
        kind: /점심|저녁|아침|식사/.test(m[1])
          ? "식사"
          : m[1] === "산책"
            ? "휴식"
            : m[1],
        count: Number(m[2]),
      });
    }
  const minutes = (s: string) =>
    Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  const start =
    date === brief.startDate && brief.firstDayStart
      ? minutes(brief.firstDayStart)
      : 540;
  const end =
    date === brief.endDate && brief.lastDayEnd
      ? minutes(brief.lastDayEnd)
      : 1080;
  return {
    exact: exact && exact <= 30 ? exact : undefined,
    minimum: end - start <= 180 ? 1 : 3,
    kinds,
  };
}

export function generatedDayIssues(
  brief: Brief,
  day: z.infer<typeof daySchema>,
  metadata = true,
  existingLockedIds: string[] = [],
) {
  const requirements = dayRequirements(brief, day.date);
  const issues: string[] = [];
  if (
    requirements.exact
      ? day.activities.length !== requirements.exact
      : day.activities.length < requirements.minimum
  )
    issues.push(
      `${day.date}: 요청 활동 수 ${requirements.exact ?? `최소 ${requirements.minimum}`}개, 생성 ${day.activities.length}개`,
    );
  for (const requirement of requirements.kinds) {
    const matching = day.activities.filter((a) => {
      if (requirement.label === "산책")
        return /산책|걷|walk|stroll/i.test(`${a.title} ${a.description}`);
      if (/아침|점심|저녁/.test(requirement.label)) {
        const hour = Number(a.time.slice(0, 2));
        return (
          a.kind === "식사" &&
          (requirement.label === "아침"
            ? hour < 11
            : requirement.label === "점심"
              ? hour >= 11 && hour < 16
              : hour >= 16)
        );
      }
      return a.kind === requirement.kind;
    });
    if (matching.length < requirement.count)
      issues.push(
        `${day.date}: ${requirement.label} 활동 ${requirement.count}개 요청, ${matching.length}개 생성`,
      );
  }
  const ids = new Set<string>();
  const confirmed = new Set([
    ...fixedActivities(brief, day.date).map((a) => a.id),
    ...existingLockedIds,
  ]);
  for (const a of day.activities) {
    if (ids.has(a.id)) issues.push(`${day.date}: 활동 ID 중복`);
    ids.add(a.id);
    if (metadata && a.locked && !confirmed.has(a.id))
      issues.push(`${day.date}: 확인되지 않은 활동의 임의 고정`);
    if (
      metadata &&
      !a.locked &&
      (!a.placeName?.trim() ||
        !a.placeCity?.trim() ||
        !a.searchNames?.some((n) => n.trim()))
    )
      issues.push(
        `${day.date}: ${a.id} 활동의 정확한 장소명·방문 도시·검색 이름 누락`,
      );
    if (
      [a.description, a.reason, a.transport, a.alternative].some((t) =>
        /(.{2,80}?)\1{9,}/u.test(t),
      )
    )
      issues.push(`${day.date}: ${a.id} 활동에 비정상 반복 문장`);
  }
  return issues;
}

export class GenerationQualityError extends Error {
  constructor(readonly issues: string[]) {
    super("GENERATION_QUALITY_FAILED");
  }
}
