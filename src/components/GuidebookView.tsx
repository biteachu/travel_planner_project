"use client";
import { useState, type ComponentProps } from "react";
import { Guidebook } from "./Guidebook";
const sections = [
  ["itinerary", "여행 일정"],
  ["map", "지도·동선"],
  ["places", "장소 해설"],
  ["dining", "맛집·술집"],
  ["practical", "여행 준비"],
] as const;
export function GuidebookView(props: ComponentProps<typeof Guidebook>) {
  const [selected, setSelected] = useState(0);
  return (
    <div className="guide-reader">
      <p className="reader-scroll-hint">
        목차를 옆으로 넘겨 지도·맛집·준비물을 확인하세요 →
      </p>
      <div
        className="guide-reader-tabs"
        role="tablist"
        aria-label="여행책 읽기"
      >
        {sections.map(([key, label], i) => (
          <button
            key={key}
            id={`reader-tab-${key}`}
            role="tab"
            aria-selected={i === selected}
            aria-controls="reader-panel"
            tabIndex={i === selected ? 0 : -1}
            onClick={() => setSelected(i)}
            onKeyDown={(event) => {
              const next =
                event.key === "ArrowRight"
                  ? (i + 1) % sections.length
                  : event.key === "ArrowLeft"
                    ? (i + sections.length - 1) % sections.length
                    : event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? sections.length - 1
                        : null;
              if (next === null) return;
              event.preventDefault();
              setSelected(next);
              document
                .getElementById(`reader-tab-${sections[next][0]}`)
                ?.focus();
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        id="reader-panel"
        role="tabpanel"
        aria-labelledby={`reader-tab-${sections[selected][0]}`}
        tabIndex={0}
      >
        {sections[selected][0] === "map" ? (
          <section className="reader-map-overview">
            <h2>날짜별 지도·동선</h2>
            <p>
              날짜를 선택해 동선을 확인하세요. 번호 핀은 시간표의 활동
              번호입니다.
            </p>
            {props.renderMap?.(0, true)}
          </section>
        ) : (
          <Guidebook
            {...props}
            section={
              sections[selected][0] as
                "itinerary" | "places" | "dining" | "practical"
            }
          />
        )}
      </div>
    </div>
  );
}
