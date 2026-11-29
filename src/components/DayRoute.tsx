import { dayPlaces, directionsLinks } from "../lib/guide-visuals";
import { activityHeading } from "../lib/reader-text";
import type { Trip } from "../lib/trip";
import type { ReactNode } from "react";
export function DayRoute({
  trip,
  index,
  lodging = true,
  interactive,
}: {
  trip: Trip;
  index: number;
  lodging?: boolean;
  interactive?: ReactNode;
}) {
  const day = trip.days[index];
  const points = dayPlaces(trip, index, lodging);
  const names = day.activities.filter((a) => lodging || a.kind !== "숙박");
  const links = directionsLinks(trip, index, lodging);
  return (
    <div className="day-route">
      <div className="route-heading">
        <h3>오늘의 동선</h3>
        <span>
          일정 {names.length}개 · 지도 연결 {points.length}개
        </span>
      </div>
      <ol className="route-stops">
        {names.map((a) => (
          <li
            key={a.id}
            value={day.activities.findIndex((item) => item.id === a.id) + 1}
          >
            {activityHeading(a.title)}
          </li>
        ))}
      </ol>
      {interactive ?? (points.length > 1 && <RouteSketch points={points} />)}
      <details className="route-note">
        <summary>동선 안내·좌표 출처</summary>
        <p>
          번호는 시간표 순서입니다. 선은 실제 도로가 아니며, 추천 후보는 예약
          확정이 아닙니다. 길찾기에서 장소와 이동 수단을 확인해 주세요.
        </p>
        {points.some((p) => p.reference) && (
          <p>주변 탐색 기준점은 확정 주소가 아닙니다.</p>
        )}
        <ul>
          {points
            .filter((p) => p.locationNote)
            .map((p) => (
              <li key={p.activityId}>
                {p.number}번 · {p.title}: {p.locationNote}
              </li>
            ))}
        </ul>
        <ul>
          {points.map((p) => (
            <li key={p.activityId}>
              <a href={p.sourceUrl} target="_blank" rel="noreferrer">
                {p.number}번 좌표 자료
              </a>
            </li>
          ))}
        </ul>
      </details>
      {points.some(
        (p) => new URL(p.sourceUrl).hostname === "www.openstreetmap.org",
      ) && (
        <small className="route-note">
          좌표 ©{" "}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
          >
            OpenStreetMap contributors · ODbL
          </a>
        </small>
      )}
      {links.length > 0 && (
        <p className="route-note">
          길찾기는 카페를 포함한 방문 장소를 연결합니다. 이동 일정과 별도
          방문지가 없는 휴식·숙소 내 휴식은 제외합니다. 버튼의 번호가 포함된
          일정입니다.
          {links.length > 1 ? " 경유지가 많아 여러 구간으로 나누었습니다." : ""}
          {!lodging ? " 숙박은 내보내기 설정에 따라 제외했습니다." : ""}
        </p>
      )}
      <div className="route-links">
        {links.map((link) => (
          <a key={link.url} href={link.url} target="_blank" rel="noreferrer">
            {link.label} ↗
          </a>
        ))}
      </div>
    </div>
  );
}
function RouteSketch({ points }: { points: ReturnType<typeof dayPlaces> }) {
  const first = points[0].lon;
  const data = points.map((p) => ({
    ...p,
    x: first + (((p.lon - first + 540) % 360) - 180),
    y: -p.lat,
  }));
  const xs = data.map((p) => p.x),
    ys = data.map((p) => p.y);
  const minX = Math.min(...xs),
    minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX,
    spanY = Math.max(...ys) - minY;
  const scale = Math.min(500 / (spanX || 1), 180 / (spanY || 1));
  const positioned = data.map((p) => ({
    ...p,
    x: 50 + (500 - spanX * scale) / 2 + (p.x - minX) * scale,
    y: 40 + (180 - spanY * scale) / 2 + (p.y - minY) * scale,
  }));
  return (
    <figure className="route-sketch">
      <svg
        viewBox="0 0 600 260"
        role="img"
        aria-label="확인된 위치의 방문 순서도. 도로 지도나 실제 경로가 아닙니다."
      >
        <polyline
          points={positioned.map((p) => `${p.x},${p.y}`).join(" ")}
          fill="none"
          stroke="#0754f8"
          strokeWidth="3"
          strokeDasharray="6 6"
        />
        {positioned.map((p) => (
          <g key={p.activityId}>
            <circle cx={p.x} cy={p.y} r="16" fill="#0754f8" />
            <text
              x={p.x}
              y={p.y + 5}
              fill="white"
              textAnchor="middle"
              fontSize="14"
            >
              {p.number}
            </text>
          </g>
        ))}
      </svg>
      <figcaption>
        좌표 기반 방문 순서도 · 직선은 실제 이동 경로가 아닙니다.
      </figcaption>
    </figure>
  );
}
