import React, { useEffect, useState } from "react";
import {
  AbsoluteFill,
  Audio,
  Composition,
  Img,
  Sequence,
  cancelRender,
  continueRender,
  delayRender,
  interpolate,
  registerRoot,
  staticFile,
  useCurrentFrame,
} from "remotion";
import timeline from "./process-timeline.json";

const BLUE = "#0754f8",
  INK = "#142139",
  MUTED = "#526078";
const cases = {
  color: {
    number: "01",
    title: "색상 — 원하는 분위기를 구체적으로",
    quote:
      "흰색과 쨍한 파란색 조합이라거나 좀 더 모던한 색상의 조합을 다양하게 적용해봐.",
    reason: "바꾼 이유  ·  선명하고 현대적인 여행책 분위기",
    before: "크림색·청록색",
    after: "흰색·파랑 + 잉크·라임",
    source: "첫 화면 원본 → 879e294 커밋 사후 재현 · CHECKLIST: 색상",
    request: "실제 요청 발췌 · docs/process/prompts.md",
  },
  font: {
    number: "02",
    title: "글꼴 — 여행책 전체에 같은 기준을",
    quote: "일단 글씨체가 너무 기본 폰트라서 전혀 예쁘지 않아.",
    reason: "바꾼 이유  ·  한글을 편하게 읽고, 제목과 내용을 구분하기",
    before: "기본 글꼴·바탕체 제목",
    after: "Pretendard·굵기와 강조 정리",
    source:
      "docs/process/before ↔ after · 같은 히로시마 예시 · CHECKLIST: 글꼴",
    request: "실제 요청 발췌 · docs/process/prompts.md",
  },
  world: {
    number: "03",
    title: "첫 화면 — 어떤 앱인지 바로 알도록",
    quote:
      "너무 시작 화면에 히로시마랑 튀르키예만 보이니까 두 곳에 대한 계획만 세워주는 것 같잖아.",
    reason: "바꾼 이유  ·  세계 여러 여행지를 계획하는 앱임을 전달하기",
    before: "특정 여행지의 예시 표지",
    after: "여러 여행지 사진·목적지 입력 안내",
    source: "docs/process/world-home 전후 원본 · CHECKLIST: 첫 화면 사진",
    request: "실제 요청 발췌 · docs/process/prompts.md",
  },
  mobile: {
    number: "04",
    title: "모바일 — 여행 중에는 읽기가 먼저",
    quote: "일단 가독성이 전반적으로 떨어져. 글자가 너무 많고.",
    reason: "바꾼 이유  ·  편집 도구보다 목차와 여행책을 먼저 보여주기",
    before: "저장·보강 도구가 먼저",
    after: "접힌 저장 메뉴·목차·표지",
    source: "screenshots/2026-11-29-reader · 같은 히로시마 예시로 배치 비교",
    request:
      "가독성 요청 발췌 → 후속 읽기 화면 개선 · guidebook-readability.md",
  },
};
type CaseKey = keyof typeof cases;
const sceneIds = [...new Set(timeline.clips.map((c) => c.scene))];
const scenes = sceneIds.map((id, i) => {
  const first = timeline.clips.find((c) => c.scene === id)!;
  const from = i === 0 ? 0 : first.startFrame - 6;
  const next = timeline.clips.find((c) => c.scene === sceneIds[i + 1]);
  return {
    id,
    from,
    frames: (next ? next.startFrame - 6 : timeline.totalFrames) - from,
  };
});

function Screenshot({
  id,
  side,
  progress,
}: {
  id: CaseKey;
  side: "before" | "after";
  progress: number;
}) {
  const mobile = id === "mobile";
  const font = id === "font";
  const w = mobile ? 176 : font ? 760 : 560;
  const x = mobile ? 24 : font ? -106 : 0;
  const y = font
    ? -interpolate(progress, [0, 0.63, 0.83, 1], [0, 0, 530, 550])
    : id === "color"
      ? -interpolate(progress, [0, 0.3, 0.7, 1], [0, 0, 100, 100])
      : 0;
  return (
    <div
      style={{
        position: "relative",
        width: 560,
        height: 381,
        overflow: "hidden",
        borderRadius: 12,
        background: mobile ? "#edf2ff" : "white",
        border: "1px solid #d8e1f0",
      }}
    >
      <Img
        src={staticFile(`process/${id}-${side}.png`)}
        style={{
          position: "absolute",
          width: w,
          maxWidth: "none",
          left: x,
          top: y,
        }}
      />
      {mobile && (
        <div
          style={{
            position: "absolute",
            left: 226,
            right: 20,
            top: 75,
            fontSize: 27,
            lineHeight: 1.65,
            fontWeight: 700,
            color: side === "after" ? BLUE : INK,
          }}
        >
          {side === "before" ? (
            <>
              기능이 앞에
              <br />
              여행책은 아래에
            </>
          ) : (
            <>
              도구는 필요할 때<br />
              여행책은 바로
            </>
          )}
          <p
            style={{
              fontSize: 18,
              fontWeight: 450,
              color: MUTED,
              marginTop: 25,
            }}
          >
            {side === "before"
              ? "읽기 전에 여러 도구를 지나갑니다."
              : "저장 메뉴를 접고 보강 도구를 옮겼습니다."}
          </p>
        </div>
      )}
    </div>
  );
}
function Comparison({ id, frames }: { id: CaseKey; frames: number }) {
  const f = useCurrentFrame(),
    c = cases[id];
  const progress = Math.min(1, f / frames);
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: 60,
          top: 70,
          fontSize: 35,
          fontWeight: 780,
        }}
      >
        <span style={{ color: BLUE, marginRight: 18 }}>{c.number}</span>
        {c.title}
      </div>
      <div
        style={{
          position: "absolute",
          left: 60,
          right: 60,
          top: 124,
          padding: "13px 20px",
          borderLeft: `4px solid ${BLUE}`,
          background: "#edf2ff",
          borderRadius: 7,
        }}
      >
        <div style={{ fontSize: 12, color: MUTED, marginBottom: 6 }}>
          {c.request}
        </div>
        <div style={{ fontSize: 21, fontWeight: 650, lineHeight: 1.35 }}>
          “{c.quote}”
        </div>
      </div>
      {(["before", "after"] as const).map((side, i) => (
        <div
          key={side}
          style={{ position: "absolute", left: 60 + i * 600, top: 218 }}
        >
          <div
            style={{
              display: "flex",
              gap: 12,
              alignItems: "center",
              marginBottom: 10,
            }}
          >
            <span
              style={{
                background: i ? BLUE : INK,
                color: "white",
                borderRadius: 5,
                padding: "4px 12px",
                fontSize: 16,
                fontWeight: 700,
              }}
            >
              {i ? "수정 후" : "수정 전"}
            </span>
            <span style={{ fontSize: 19, fontWeight: 650 }}>{c[side]}</span>
          </div>
          <Screenshot id={id} side={side} progress={progress} />
        </div>
      ))}
      <div
        style={{
          position: "absolute",
          left: 60,
          top: 644,
          fontSize: 13,
          color: MUTED,
        }}
      >
        {c.source}
        {id === "world"
          ? " · 사진: Ryunosuke Kikuno, Otis w, NIR HIMI / Unsplash"
          : ""}
      </div>
      <div
        style={{
          position: "absolute",
          left: 60,
          top: 672,
          fontSize: 23,
          fontWeight: 700,
          color: BLUE,
        }}
      >
        {c.reason}
      </div>
    </>
  );
}
function TitleScene({ kind }: { kind: string }) {
  const f = useCurrentFrame();
  const intro = kind === "intro",
    verify = kind === "verify";
  if (verify)
    return (
      <>
        <div
          style={{
            position: "absolute",
            left: 60,
            top: 78,
            fontSize: 38,
            fontWeight: 780,
          }}
        >
          수정한 뒤, 무엇을 확인했나요?
        </div>
        <div
          style={{
            position: "absolute",
            left: 60,
            right: 60,
            top: 152,
            display: "flex",
            gap: 24,
          }}
        >
          {[
            [
              "01",
              "변경 기록",
              "처음 상태 → 내가 바꾼 것 → 이유",
              "CHECKLIST.md",
              "색상 · 글꼴 · 첫 화면 사진",
              "모바일 편집 도구 위치 · 목차",
            ],
            [
              "02",
              "실제 요청",
              "사용자 문장과 변경 근거 연결",
              "docs/process/prompts.md",
              "원문 발췌와 설명을 구분",
              "전후 캡처·관련 커밋 보존",
            ],
            [
              "03",
              "검증 범위",
              "운영 계정 저장·불러오기·충돌 보호",
              "account-conflict-protection.md",
              "두 탭의 수정본 보존 확인",
              "별도 물리 기기 검증은 남은 항목",
            ],
          ].map((a, i) => (
            <div
              key={a[0]}
              style={{
                flex: 1,
                height: 365,
                padding: 25,
                borderRadius: 16,
                border: "1px solid #dae2ef",
                background: f > i * 35 ? "#fff" : "#f5f7fc",
              }}
            >
              <div style={{ fontSize: 50, color: BLUE, fontWeight: 800 }}>
                {a[0]}
              </div>
              <h2 style={{ fontSize: 29, margin: "16px 0" }}>{a[1]}</h2>
              <p style={{ fontSize: 21, lineHeight: 1.5, minHeight: 65 }}>
                {a[2]}
              </p>
              <p style={{ fontSize: 12, color: MUTED }}>{a[3]}</p>
              <p style={{ fontSize: 19, lineHeight: 1.7 }}>
                {a[4]}
                <br />
                {a[5]}
              </p>
            </div>
          ))}
        </div>
        <div
          style={{
            position: "absolute",
            left: 60,
            top: 567,
            fontSize: 25,
            color: BLUE,
            fontWeight: 700,
          }}
        >
          “확인했다”는 말에는, 확인한 범위도 함께 남겼습니다.
        </div>
        <div
          style={{
            position: "absolute",
            left: 60,
            top: 616,
            fontSize: 16,
            color: MUTED,
          }}
        >
          기존 문서의 검증 기록 요약 · 이 영상 제작 중 계정 시험을 다시 실행한
          것은 아닙니다.
        </div>
      </>
    );
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: 60,
          top: 100,
          fontSize: 20,
          color: BLUE,
          fontWeight: 700,
        }}
      >
        {intro
          ? "실제 요청과 전후 화면으로 보는"
          : "문제 발견 → 구체적인 요청 → 수정 → 확인"}
      </div>
      <div
        style={{
          position: "absolute",
          left: 60,
          top: 151,
          fontSize: intro ? 68 : 62,
          fontWeight: 800,
          lineHeight: 1.18,
          letterSpacing: -2,
        }}
      >
        {intro ? (
          <>
            여행의 결<br />
            만든 과정 소개
          </>
        ) : (
          <>
            AI의 첫 결과에서,
            <br />
            내가 원하는 여행책으로.
          </>
        )}
      </div>
      <div
        style={{
          position: "absolute",
          left: 65,
          top: 365,
          fontSize: 25,
          color: MUTED,
          lineHeight: 1.8,
        }}
      >
        {intro ? (
          <>
            취향에 맞는 여행 계획을 한 권의 가이드북으로.
            <br />
            내가 요청하고, 비교하고, 다시 고친 네 가지 장면.
          </>
        ) : (
          <>
            사용자의 판단과 피드백을 화면에 반영했습니다.
            <br />
            제작 코드·체크리스트·요청 기록을 함께 남겼습니다.
          </>
        )}
      </div>
      <div
        style={{
          position: "absolute",
          left: 60,
          top: 508,
          display: "flex",
          gap: 14,
        }}
      >
        {["색상", "글꼴", "첫 화면", "모바일 읽기"].map((x, i) => (
          <div
            key={x}
            style={{
              borderRadius: 9,
              background: i % 2 ? INK : BLUE,
              color: "white",
              padding: "14px 25px",
              fontSize: 23,
            }}
          >{`0${i + 1}  ${x}`}</div>
        ))}
      </div>
      <div
        style={{
          position: "absolute",
          left: 65,
          top: 600,
          fontSize: 17,
          color: MUTED,
        }}
      >
        {intro
          ? "원본 캡처와 커밋 재현 화면을 구분해 사용했습니다."
          : "github.com/biteachu/travel_planner_project"}
      </div>
    </>
  );
}
function ProcessVideo() {
  const [handle] = useState(() => delayRender("Process font"));
  const f = useCurrentFrame();
  useEffect(() => {
    Promise.all(
      [450, 650, 700, 780, 800].map((w) =>
        document.fonts.load(`${w} 24px ProcessFont`),
      ),
    )
      .then(() => continueRender(handle))
      .catch(cancelRender);
  }, [handle]);
  const clip = timeline.clips.find(
    (c) => f >= c.startFrame && f < c.startFrame + c.frames + 10,
  );
  return (
    <AbsoluteFill
      style={{
        background: "#f8faff",
        fontFamily: "ProcessFont,sans-serif",
        color: INK,
      }}
    >
      <Audio src={staticFile("process/audio/full.wav")} />
      <style>{`@font-face{font-family:ProcessFont;src:url('${staticFile("fonts/PretendardVariable.woff2")}');font-weight:100 900}*{box-sizing:border-box}`}</style>
      <div
        style={{
          position: "relative",
          width: 1280,
          height: 720,
          transform: "scale(1.5)",
          transformOrigin: "top left",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 60,
            right: 60,
            top: 26,
            display: "flex",
            justifyContent: "space-between",
            fontSize: 16,
            fontWeight: 700,
          }}
        >
          <span>여행의 결</span>
          <span style={{ color: MUTED, fontWeight: 450 }}>
            만든 과정 소개 · 실제 요청과 개선 기록
          </span>
        </div>
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 1280,
            height: 720,
            transform: "scaleY(.87)",
            transformOrigin: "top left",
          }}
        >
          {scenes.map((s) => (
            <Sequence key={s.id} from={s.from} durationInFrames={s.frames}>
              {s.id in cases ? (
                <Comparison id={s.id as CaseKey} frames={s.frames} />
              ) : (
                <TitleScene kind={s.id} />
              )}
            </Sequence>
          ))}
        </div>
        <div
          style={{
            position: "absolute",
            left: 60,
            right: 60,
            top: 620,
            height: 82,
            borderRadius: 10,
            background: INK,
            color: "white",
            padding: "8px 28px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 22,
            lineHeight: 1.4,
            fontWeight: 600,
            textAlign: "center",
            wordBreak: "keep-all",
          }}
        >
          {clip?.text}
        </div>
        <div
          style={{
            position: "absolute",
            bottom: 0,
            height: 4,
            width: `${(f / (timeline.totalFrames - 1)) * 100}%`,
            background: BLUE,
          }}
        />
      </div>
    </AbsoluteFill>
  );
}
registerRoot(() => (
  <Composition
    id="TravelProcessNarrated"
    component={ProcessVideo}
    durationInFrames={timeline.totalFrames}
    fps={30}
    width={1920}
    height={1080}
  />
));
