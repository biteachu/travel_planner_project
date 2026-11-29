import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runAgent, stageSchema } from "../../../lib/agents";
import { readLimitedBody, RequestTooLarge } from "../../../lib/request-body";
import {
  assertNoBookingReferences,
  BookingPrivacyError,
} from "../../../lib/booking-privacy";
import {
  acquireAgentPermit,
  LimiterUnavailable,
} from "../../../lib/agent-limit";
export const runtime = "nodejs";
export const maxDuration = 240;
const input = z.object({
  key: z.string().trim().min(15).max(300),
  stage: stageSchema,
  payload: z.unknown(),
});
const headers = { "Cache-Control": "no-store" };
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  // Next's local dev server canonicalizes nextUrl to localhost although the
  // installed PC app uses the fixed loopback origin. Keep this exception local.
  const localOrigin =
    process.env.TRAVEL_LOCAL_CHATGPT === "1" &&
    !process.env.VERCEL &&
    request.headers.get("host") === "127.0.0.1:3417" &&
    origin === "http://127.0.0.1:3417";
  if (origin && origin !== request.nextUrl.origin && !localOrigin)
    return NextResponse.json(
      { error: "허용되지 않은 요청 출처입니다." },
      { status: 403, headers },
    );
  let release: (() => Promise<void>) | null = null;
  const deadline = AbortSignal.timeout(210000);
  try {
    const body = await readLimitedBody(request);
    const parsed = input.parse(JSON.parse(body));
    assertNoBookingReferences(parsed.payload);
    release = await acquireAgentPermit(parsed.key);
    if (!release)
      return NextResponse.json(
        {
          error:
            "요청이 진행 중이거나 잠시 사용량 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.",
        },
        { status: 429, headers },
      );
    const result = await runAgent(
      parsed.key,
      parsed.stage,
      parsed.payload,
      AbortSignal.any([request.signal, deadline]),
    );
    return NextResponse.json(result, { headers });
  } catch (e) {
    if (deadline.aborted)
      return NextResponse.json(
        {
          error:
            "응답 대기 시간이 초과되었습니다. 완료한 단계는 유지됩니다. 잠시 후 이어서 만들기를 눌러 주세요.",
        },
        { status: 504, headers },
      );
    if (e instanceof BookingPrivacyError)
      return NextResponse.json({ error: e.message }, { status: 400, headers });
    if (e instanceof LimiterUnavailable)
      return NextResponse.json(
        {
          error:
            "생성 서비스의 요청 제한 저장소에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.",
        },
        { status: 503, headers },
      );
    if (e instanceof RequestTooLarge)
      return NextResponse.json(
        { error: "여행 데이터가 너무 큽니다. 구간을 줄여 주세요." },
        { status: 413, headers },
      );
    // Never return provider error text: it can include request content or credentials.
    const status = (e as { status?: number }).status;
    const invalid = e instanceof z.ZodError || e instanceof SyntaxError;
    const message = e instanceof Error ? e.message : "";
    const error = message === "GENERATION_QUALITY_FAILED"
      ? "요청한 활동 수·장소 정보 검사를 통과하지 못했습니다. 불완전한 일정은 적용하지 않았으며 완료한 날짜는 유지됩니다. 이어서 만들기로 다시 시도할 수 있습니다."
      : invalid
      ? "입력 또는 AI 응답 형식이 올바르지 않습니다. 조건을 확인하고 다시 시도해 주세요."
      : message === "MODEL_OUTPUT_LIMIT"
        ? "Claude 응답이 출력 한도에 도달했습니다. 완료한 단계는 유지됩니다. 여행 구간이나 요청 분량을 줄여 다시 시도해 주세요."
        : message === "MODEL_REFUSAL"
          ? "Claude가 이 요청에 대한 응답을 제공하지 않았습니다. 여행 조건과 요청 내용을 확인해 주세요."
          : message === "MODEL_INCOMPLETE"
            ? "Claude 응답이 끝나지 않아 적용하지 않았습니다. 완료한 단계는 유지됩니다. 다시 시도해 주세요."
            : message === "OPEN_RESEARCH_UNAVAILABLE"
              ? "공개 여행 자료를 불러오지 못했습니다. 완료한 단계는 유지됩니다. 잠시 후 다시 시도해 주세요."
              : message === "EVIDENCE_REFERENCE_INVALID"
                ? "조사 자료에 없는 출처를 참조한 응답입니다. 다시 시도해 주세요."
                : message === "CONSTRAINT_VIOLATION"
                  ? "확정 예약 또는 활동 가능 시간을 지키지 않은 일정입니다. 조건을 확인하고 다시 시도해 주세요."
                  : message === "LOCKED_CHANGED"
                    ? "고정 일정이 변경된 수정안은 적용할 수 없습니다."
                    : message === "ABORTED"
                      ? "요청을 중단했습니다."
                      : status === 401 || status === 403
                        ? "API 키와 모델 사용 권한을 확인해 주세요."
                        : status === 429
                          ? "Anthropic 사용량 한도에 도달했습니다. API 요금·할당량을 확인해 주세요."
                          : "AI 요청을 완료하지 못했습니다. 키·모델 권한·네트워크를 확인하고 다시 시도해 주세요.";
    return NextResponse.json(
      { error },
      { status: invalid ? 400 : status === 429 ? 429 : 502, headers },
    );
  } finally {
    await release?.();
  }
}
