"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  dayPlaces,
  placeSchema,
  type GuidePlace,
  type PlaceCandidate,
} from "../lib/guide-visuals";
import type { Trip } from "../lib/trip";
import { activityHeading } from "../lib/reader-text";
import { routeTargets } from "../lib/route-targets";
const RouteMap = dynamic(() => import("./RouteMap"), {
  ssr: false,
  loading: () => <p>지도를 불러오는 중입니다…</p>,
});
const ItineraryMap = dynamic(() => import("./ItineraryMap"), {
  ssr: false,
  loading: () => <p>동선 지도를 불러오는 중입니다…</p>,
});
export function LiveDayMap({
  trip,
  index,
  onPlaces,
  initiallyOpen = false,
}: {
  trip: Trip;
  index: number;
  initiallyOpen?: boolean;
  onPlaces: (places: GuidePlace[]) => void;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [activeDay, setActiveDay] = useState(index);
  const [provider, setProvider] = useState("route");
  const [selected, setSelected] = useState("");
  const points = useMemo(() => dayPlaces(trip, activeDay), [trip, activeDay]);
  const distinctLocations = new Set(points.map((p) => `${p.lat},${p.lon}`))
    .size;
  const unresolved = trip.days[activeDay].activities.filter(
    (a) => !points.some((p) => p.activityId === a.id),
  );
  const started = useRef(false);
  useEffect(() => {
    if (initiallyOpen && !started.current) {
      started.current = true;
      void showMap(index, true);
    }
    // Opening the map tab resolves missing coordinates once, without another click.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function showMap(dayIndex = activeDay, changingDay = false) {
    if (open && !changingDay) {
      setOpen(false);
      return;
    }
    setOpen(true);
    setActiveDay(dayIndex);
    setSelected("");
    setMessage("");
    const targets = routeTargets(trip, dayIndex);
    if (!targets.length) return;
    setBusy(true);
    const day = trip.days[dayIndex];
    const found: GuidePlace[] = [];
    let failed = false;
    try {
      for (const { activity, query, city, aliases, reference } of targets) {
        const response = await fetch("/api/place-media", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query,
            city,
            aliases,
            photos: false,
            route: true,
          }),
        }).catch(() => null);
        if (!response?.ok) {
          failed = true;
          continue;
        }
        const data = await response.json().catch(() => null);
        const match = (data?.candidates as PlaceCandidate[] | undefined)?.[0];
        if (!match) continue;
        const parsed = placeSchema.safeParse({
          ...match,
          activityId: activity.id,
          activityTitle: activity.title,
          city: day.city,
          reference: reference || match.reference,
          candidate: activity.venueCandidate === true,
        });
        if (parsed.success) found.push(parsed.data);
      }
      onPlaces(found);
      setMessage(
        found.length
          ? `${found.length}개 일정의 장소를 연결했습니다. 역·상점가는 기준 지점으로 표시되며, 식당·숙소 추천 후보는 예약 확정이 아닙니다.`
          : failed
            ? "위치 조회 서비스에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요."
            : "구체적인 장소명이 없는 일정은 위치를 확정할 수 없습니다. ‘사진·지도 보완’에서 기준 장소를 선택할 수 있습니다.",
      );
    } catch {
      setMessage(
        "위치 조회에 실패했습니다. Google Maps 길찾기를 이용하거나 잠시 후 다시 시도해 주세요.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="live-map-panel">
      <button
        className="secondary"
        disabled={busy}
        onClick={() => showMap()}
        aria-expanded={open}
      >
        {busy
          ? "장소 위치를 찾는 중…"
          : open
            ? "지도 접기"
            : "지도에서 동선 보기"}
      </button>
      {open && (
        <section className="journey-route" aria-label="날짜별 여행 동선">
          <header className="journey-route-header">
            <div>
              <span className="journey-eyebrow">MY TRAVEL ROUTE</span>
              <h3>{trip.days[activeDay].city}의 하루</h3>
              <p>
                {trip.days[activeDay].date} · 위치가 연결된 {points.length}개
                일정
              </p>
            </div>
            <strong>DAY {String(activeDay + 1).padStart(2, "0")}</strong>
          </header>
          <div className="journey-days" aria-label="지도 날짜 선택">
            {trip.days.map((day, i) => (
              <button
                key={day.date}
                disabled={busy}
                aria-pressed={activeDay === i}
                onClick={() => showMap(i, true)}
              >
                <b>{i + 1}일차</b>
                <span>{day.city}</span>
              </button>
            ))}
          </div>
          <div className="journey-providers" aria-label="지도 종류">
            <button
              aria-pressed={provider === "route"}
              onClick={() => setProvider("route")}
            >
              번호 동선 지도
            </button>
            <button
              aria-pressed={provider === "google"}
              onClick={() => setProvider("google")}
            >
              한국어 Google 지도
            </button>
          </div>
          {message && <p role="status">{message}</p>}
          {!busy && unresolved.length > 0 && (
            <button
              className="secondary"
              onClick={() => showMap(activeDay, true)}
            >
              누락된 {unresolved.length}개 장소 다시 찾기
            </button>
          )}
          {points.length > 0 && distinctLocations < 2 && (
            <p className="route-note">
              {points.length > 1
                ? "여러 일정이 같은 위치에 연결되어 번호를 한 핀에 묶었습니다."
                : "현재 위치가 연결된 장소가 한 곳입니다."}{" "}
              서로 다른 위치가 두 곳 이상 있어야 점선 동선이 보입니다.
            </p>
          )}
          <div className="journey-route-body">
            <div className="journey-map-column">
              {points.length > 0 ? (
                provider === "route" ? (
                  <ItineraryMap
                    points={points}
                    selected={selected}
                    onSelect={setSelected}
                  />
                ) : (
                  <RouteMap points={points} />
                )
              ) : (
                <div className="journey-map-empty">
                  {busy
                    ? "방문 장소의 위치를 찾고 있습니다…"
                    : "연결된 장소가 없습니다. 사진·지도 보완에서 장소를 연결해 주세요."}
                </div>
              )}
              {selected && points.find((p) => p.activityId === selected) && (
                <p className="journey-selected">
                  {points.find((p) => p.activityId === selected)?.number}번 ·{" "}
                  {points.find((p) => p.activityId === selected)?.title}
                </p>
              )}
            </div>
            <ol className="journey-stop-list">
              {trip.days[activeDay].activities.map((a, i) => {
                const point = points.find((p) => p.activityId === a.id);
                return (
                  <li key={a.id}>
                    <button
                      onClick={() => setSelected(a.id)}
                      aria-pressed={selected === a.id}
                    >
                      <span className="journey-stop-number">{i + 1}</span>
                      <span>
                        <small>
                          {a.time} · {a.kind}
                        </small>
                        <strong>{activityHeading(a.title)}</strong>
                        <small>
                          {point
                            ? `${point.candidate ? "추천 후보" : "위치 연결"}${point.reference ? " · 주변 탐색 기준점" : ""}`
                            : "위치 미정"}
                        </small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
          {!busy && points.length > 0 && unresolved.length > 0 && (
            <p className="route-note">
              위치 미정: {unresolved.map((a) => a.title).join(" / ")}. 구체적인
              업체·장소를 선택한 뒤 연결해 주세요.
            </p>
          )}
          <details className="route-note">
            <summary>지도 읽는 법·표시 언어</summary>
            <p>
              번호는 시간표 순서이며 점선은 방문 순서입니다. 실제
              도로·소요시간이 아닙니다. 위치가 연결된 장소만 지도에 포함하며,
              미정 장소를 제외한 경로는 하루 전체 동선과 다를 수 있습니다.
            </p>
            <p className="route-note">
              지도 지명은 한국어, 영어 순으로 표시하며 번역이 없는 지명은
              현지어로 표시됩니다. 한국어 Google 지도로도 전환할 수 있습니다.
            </p>
          </details>
          <details className="route-note">
            <summary>장소별 좌표 근거</summary>
            <ul>
              {points.map((point) => (
                <li key={point.activityId}>
                  <a href={point.sourceUrl} target="_blank" rel="noreferrer">
                    {point.number}번 · {point.title}
                  </a>
                  {point.locationNote &&
                    ` — ${point.locationNote.replace(/\s*·?\s*© OpenStreetMap contributors\s*\(ODbL\)/g, "")}`}
                </li>
              ))}
            </ul>
          </details>
          {points.some(
            (p) => new URL(p.sourceUrl).hostname === "www.openstreetmap.org",
          ) && (
            <p className="route-note">
              보완한 장소 좌표: ©{" "}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noreferrer"
              >
                OpenStreetMap contributors · ODbL
              </a>
            </p>
          )}
        </section>
      )}
    </div>
  );
}
