import React, { useEffect, useState } from "react";
import {
  AbsoluteFill,
  Audio,
  Composition,
  Img,
  Sequence,
  continueRender,
  delayRender,
  cancelRender,
  interpolate,
  registerRoot,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { Guidebook } from "../src/components/Guidebook";
import { tokyoExample } from "../src/lib/public-example";
import { guidebookCss } from "../src/lib/guidebook-style";
import timeline from "./narration-timeline.json";
import photos from "./photo-assets.json";
const BLUE = "#0754f8",
  INK = "#142139";
const labels: Record<string, string> = {
  intro: "자유여행을 위한 나만의 여행책",
  input: "01  여행 조건을 알려주세요",
  itinerary: "02  완성된 여행책을 펼쳐보세요",
  map: "03  지도에서 동선을 확인하세요",
  edit: "04  내 여행답게 다듬으세요",
  ledger: "05  함께 쓴 돈을 정리하세요",
  save: "06  저장하고 여행에 가져가세요",
  closing: "계획은 꼼꼼하게, 여행은 나답게.",
};
function BookView({
  section,
  pan = 0,
}: {
  section: "itinerary" | "places" | "dining";
  pan?: number;
}) {
  const imageData = Object.fromEntries(
    photos.map((p) => [p.file, staticFile(p.local)]),
  );
  return (
    <div
      className={`actual-book ${section}`}
      style={{
        width: 1080,
        transform: `translateY(${-pan}px)`,
        background: "#fff",
      }}
    >
      <Guidebook
        trip={tokyoExample}
        section={section}
        imageData={imageData}
        offline
      />
    </div>
  );
}
function Viewport({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        position: "absolute",
        left: 70,
        top: 150,
        width: 1140,
        height: 452,
        border: "1px solid #d7e0ef",
        borderRadius: 14,
        overflow: "hidden",
        background: "#fff",
        boxShadow: "0 15px 45px #14213918",
      }}
    >
      {children}
    </div>
  );
}
function Scene({ item }: { item: (typeof timeline)[number] }) {
  const f = useCurrentFrame(),
    id = item.id;
  const progress = interpolate(f, [15, item.frames - 15], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const opacity = interpolate(f, [0, 10], [0, 1], {
    extrapolateRight: "clamp",
  });
  const pic = (src: string, style: React.CSSProperties) => (
    <Img src={staticFile(src)} style={style} />
  );
  const pageStage = Math.min(2, Math.floor(f / (item.frames / 3)));
  return (
    <AbsoluteFill style={{ opacity }}>
      <div
        style={{
          position: "absolute",
          left: 70,
          top: 84,
          color: BLUE,
          fontWeight: 750,
          fontSize: 30,
          letterSpacing: -0.8,
        }}
      >
        {labels[id]}
      </div>
      {["itinerary", "save"].includes(id) && (
        <div
          style={{
            position: "absolute",
            left: 85,
            top: 602,
            fontSize: 11,
            color: "#526078",
          }}
        >
          사진: くろふね / Wikimedia Commons · CC BY 3.0 · 화면 발췌·크기 조정
        </div>
      )}
      {id === "intro" && (
        <>
          <div style={{ position: "absolute", left: 70, top: 210, width: 560 }}>
            <h1
              style={{
                fontSize: 62,
                lineHeight: 1.23,
                letterSpacing: -2,
                margin: 0,
              }}
            >
              어디부터
              <br />
              계획해야 할까요?
            </h1>
            <p style={{ fontSize: 27, lineHeight: 1.7, color: "#526078" }}>
              여행지와 취향이
              <br />
              <strong style={{ color: BLUE }}>한 권의 여행책</strong>이 됩니다.
            </p>
          </div>
          <div
            style={{
              position: "absolute",
              left: 690,
              top: 160,
              width: 510,
              height: 440,
              borderRadius: 20,
              overflow: "hidden",
            }}
          >
            {pic("home-desktop.png", {
              width: 1100,
              maxWidth: "none",
              marginLeft: -520,
              marginTop: -125,
            })}
          </div>
        </>
      )}
      {id === "input" && (
        <Viewport>
          {pic("preferences.png", {
            width: 1280,
            maxWidth: "none",
            marginLeft: -140,
            marginTop: -300,
          })}
          <div
            style={{
              position: "absolute",
              left: 25,
              top: 30,
              width: 360,
              background: INK,
              color: "white",
              padding: 27,
              borderRadius: 12,
            }}
          >
            <div style={{ color: "#ceff64", fontSize: 17 }}>나의 여행 조건</div>
            <div style={{ fontSize: 30, lineHeight: 1.65, marginTop: 12 }}>
              어디로 · 언제
              <br />
              좋아하는 활동
              <br />
              예산 · 여행의 속도
            </div>
            <div style={{ fontSize: 20, marginTop: 18 }}>
              입력 → AI 조사·계획 제안
            </div>
          </div>
        </Viewport>
      )}
      {id === "itinerary" && (
        <Viewport>
          <div
            style={{
              height: 45,
              display: "flex",
              gap: 10,
              padding: "5px 25px",
              background: "#f4f7ff",
            }}
          >
            {["여행 일정", "장소 해설", "맛집·술집"].map((t, i) => (
              <span
                key={t}
                style={{
                  background: i === pageStage ? BLUE : "#fff",
                  color: i === pageStage ? "white" : INK,
                  padding: "5px 20px",
                  borderRadius: 7,
                  fontSize: 17,
                }}
              >
                {t}
              </span>
            ))}
          </div>
          <div
            style={{
              marginLeft: 30,
              height: 407,
              overflow: "hidden",
              position: "relative",
            }}
          >
            <BookView
              section={(["itinerary", "places", "dining"] as const)[pageStage]}
              pan={pageStage === 0 ? 70 : pageStage === 1 ? 55 : 90}
            />
          </div>
        </Viewport>
      )}
      {id === "map" && (
        <Viewport>
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: 680,
              height: 452,
              overflow: "hidden",
            }}
          >
            {pic("trailer/route.png", {
              width: 680,
              marginTop: -260 - progress * 20,
            })}
          </div>
          <div style={{ position: "absolute", left: 735, top: 90, width: 330 }}>
            <h2 style={{ fontSize: 35, lineHeight: 1.4, margin: 0 }}>
              번호로 순서를,
              <br />
              지도로 위치를.
            </h2>
            <p style={{ fontSize: 23, lineHeight: 1.8 }}>
              날짜별 동선 확인
              <br />
              다음 장소 길찾기
            </p>
            <p style={{ fontSize: 16, color: "#526078" }}>
              점선은 방문 순서를 나타냅니다.
              <br />
              실제 도로 경로와는 다릅니다.
            </p>
          </div>
        </Viewport>
      )}
      {id === "edit" && (
        <Viewport>
          {pic("editor.png", { width: 1140, marginTop: -120 - progress * 100 })}
          <div
            style={{
              position: "absolute",
              right: 28,
              top: 25,
              padding: "15px 24px",
              background: BLUE,
              color: "white",
              borderRadius: 9,
              fontSize: 24,
            }}
          >
            시간과 내용을 수정 · 중요한 일정 고정
          </div>
        </Viewport>
      )}
      {id === "ledger" && (
        <Viewport>
          {pic("trailer/ledger.png", {
            width: 1040,
            maxWidth: "none",
            position: "absolute",
            left: 110,
            top: -550 - progress * 110,
          })}
          <div
            style={{
              position: "absolute",
              left: 20,
              top: 30,
              width: 390,
              padding: 25,
              background: INK,
              color: "white",
              borderRadius: 10,
            }}
          >
            <h2 style={{ fontSize: 34, margin: "0 0 20px" }}>
              누가 냈고,
              <br />
              누가 함께 썼나요?
            </h2>
            <p style={{ fontSize: 22 }}>지출별 참여자끼리 정산</p>
            <p style={{ fontSize: 15, color: "#c2cfe2" }}>
              시연용 예시 지출 · 실제 송금은 하지 않습니다.
            </p>
          </div>
        </Viewport>
      )}
      {id === "save" && (
        <Viewport>
          <div style={{ width: 620, overflow: "hidden", height: 452 }}>
            <BookView section="places" pan={145 + progress * 100} />
          </div>
          <div style={{ position: "absolute", left: 680, top: 60, width: 400 }}>
            <h2 style={{ fontSize: 38, lineHeight: 1.4, margin: 0 }}>
              여행 중에도
              <br />
              다시 펼쳐보세요.
            </h2>
            <p style={{ fontSize: 25, lineHeight: 1.8 }}>
              계정에 저장·불러오기
              <br />
              HTML 여행책 내려받기
            </p>
            <p style={{ fontSize: 17, color: "#526078" }}>
              오프라인 사진은 포함 준비가 필요합니다.
              <br />
              지도·외부 링크는 인터넷 연결이 필요합니다.
            </p>
          </div>
        </Viewport>
      )}
      {id === "closing" && (
        <div
          style={{
            position: "absolute",
            left: 70,
            top: 150,
            right: 70,
            height: 452,
            background: BLUE,
            color: "white",
            borderRadius: 18,
            padding: "40px 50px",
          }}
        >
          <h1 style={{ fontSize: 66, margin: "0 0 15px", letterSpacing: -2 }}>
            여행의 결
          </h1>
          <p style={{ fontSize: 35, margin: "15px 0" }}>
            키 없이 도쿄 예시부터 만나보세요.
          </p>
          <div style={{ fontSize: 25, color: "#ceff64", marginTop: 27 }}>
            travel-planner-project-eight.vercel.app
          </div>
          <p style={{ fontSize: 19, marginTop: 30 }}>
            새 여행 생성에는 본인 Claude API 키와 이용 요금이 필요합니다.
          </p>
        </div>
      )}
      <div
        style={{
          position: "absolute",
          left: 70,
          right: 70,
          top: 620,
          height: 82,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          fontSize: 23,
          lineHeight: 1.35,
          fontWeight: 600,
          background: INK,
          color: "white",
          borderRadius: 10,
          padding: "10px 30px",
          whiteSpace: "pre-line",
        }}
      >
        {item.caption}
      </div>
    </AbsoluteFill>
  );
}
function TrailerNarrated() {
  const [handle] = useState(() =>
    delayRender("Narrated trailer font and photos"),
  );
  useEffect(() => {
    Promise.all([
      document.fonts.load("600 24px VideoFont"),
      document.fonts.load("750 24px VideoFont"),
      ...photos.map(
        (p) =>
          new Promise<void>((resolve, reject) => {
            const i = new Image();
            i.onload = () => resolve();
            i.onerror = () => reject(new Error(p.local));
            i.src = staticFile(p.local);
          }),
      ),
    ])
      .then(() => continueRender(handle))
      .catch(cancelRender);
  }, [handle]);
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill
      style={{
        background: "#f8faff",
        fontFamily: "VideoFont,sans-serif",
        color: INK,
      }}
    >
      <Audio src={staticFile("narration/full-55s.wav")} />
      <style>
        {guidebookCss.replace(/@font-face\{[^}]+\}/g, "") +
          `@font-face{font-family:VideoFont;src:url('${staticFile("fonts/PretendardVariable.woff2")}');font-weight:100 900} .actual-book *{font-family:VideoFont,sans-serif!important}.actual-book .book-photo-spread,.actual-book .book-cover,.actual-book .book-contents,.actual-book #overview,.actual-book .day-route,.actual-book .book-footer{display:none!important}.actual-book .guidebook{max-width:none}.actual-book .book-day{margin:0 40px}.actual-book .book-activity .destination-photo{float:right;width:300px;margin:0 0 15px 25px}.actual-book .destination-photo img{height:220px;object-fit:cover}.actual-book .place-guide-card{display:grid;grid-template-columns:400px 1fr}.actual-book .place-guide-copy{padding:24px}.actual-book .place-guide-card .destination-photo img{height:320px}.actual-book section{padding:24px 40px}.actual-book .book-activity h3{font-size:24px}.actual-book p{font-size:19px}.actual-book .source-links,.actual-book .book-activity~.book-activity{margin-top:15px}.actual-book [hidden]{display:none!important}`}
      </style>
      <div
        style={{
          position: "relative",
          width: 1280,
          height: 720,
          transform: "scale(1.5)",
          transformOrigin: "top left",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 70,
            right: 70,
            top: 28,
            display: "flex",
            justifyContent: "space-between",
            fontSize: 17,
            fontWeight: 750,
          }}
        >
          <span>여행의 결</span>
          <span style={{ fontWeight: 450, color: "#526078" }}>
            실제 앱 화면·공개 예시로 보는 사용 흐름
          </span>
        </div>
        {timeline.map((item, i) => (
          <Sequence
            key={item.id}
            from={i === 0 ? 0 : item.startFrame - 3}
            durationInFrames={
              (i === timeline.length - 1
                ? 1650
                : timeline[i + 1].startFrame - 3) -
              (i === 0 ? 0 : item.startFrame - 3)
            }
          >
            <Scene item={item} />
          </Sequence>
        ))}
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            height: 4,
            width: `${(frame / 1649) * 100}%`,
            background: BLUE,
          }}
        />
      </div>
    </AbsoluteFill>
  );
}
registerRoot(() => (
  <Composition
    id="TravelTrailerNarrated55"
    component={TrailerNarrated}
    durationInFrames={1650}
    fps={30}
    width={1920}
    height={1080}
  />
));
