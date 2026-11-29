"use client";
import { useEffect, useRef, useState } from "react";
import {
  Map,
  Marker,
  NavigationControl,
  LngLatBounds,
  setWorkerUrl,
  getVersion,
} from "maplibre-gl";
import type { GuidePlace } from "../lib/guide-visuals";
import { routeCoordinates } from "../lib/route-coordinates";
type Point = GuidePlace & { number: number };
export default function ItineraryMap({
  points,
  selected,
  onSelect,
}: {
  points: Point[];
  selected: string;
  onSelect: (id: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<Map | null>(null);
  const select = useRef(onSelect);
  select.current = onSelect;
  const selection = useRef(selected);
  selection.current = selected;
  const pins = useRef<{ marker: Marker; ids: string[] }[]>([]);
  const [error, setError] = useState(false);
  function fit() {
    if (!map.current || !points.length) return;
    const bounds = new LngLatBounds();
    routeCoordinates(points).forEach((p) => bounds.extend(p));
    map.current.fitBounds(bounds, { padding: 65, maxZoom: 15, duration: 0 });
  }
  useEffect(() => {
    if (!container.current || !points.length) return;
    setError(false);
    let instance: Map;
    try {
      setWorkerUrl(`/vendor/maplibre/${getVersion()}/maplibre-gl-worker.mjs`);
      instance = new Map({
        container: container.current,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [points[0].lon, points[0].lat],
        zoom: 12,
        attributionControl: { compact: true },
        cooperativeGestures: true,
      });
    } catch {
      setError(true);
      return;
    }
    map.current = instance;
    instance.addControl(
      new NavigationControl({ showCompass: false }),
      "top-right",
    );
    const timeout = setTimeout(() => setError(true), 20000);
    instance.on("load", () => {
      clearTimeout(timeout);
      setError(false);
      for (const layer of instance.getStyle().layers) {
        if (
          layer.type === "symbol" &&
          JSON.stringify(layer.layout?.["text-field"] ?? "").includes("name")
        )
          instance.setLayoutProperty(layer.id, "text-field", [
            "coalesce",
            ["get", "name:ko"],
            ["get", "name:en"],
            ["get", "name:latin"],
            ["get", "name"],
          ]);
      }
      if (points.length > 1) {
        instance.addSource("visit-order", {
          type: "geojson",
          data: {
            type: "Feature",
            properties: {},
            geometry: {
              type: "LineString",
              coordinates: routeCoordinates(points),
            },
          },
        });
        instance.addLayer({
          id: "route-halo",
          type: "line",
          source: "visit-order",
          paint: { "line-color": "#fff", "line-width": 7 },
        });
        instance.addLayer({
          id: "route-line",
          type: "line",
          source: "visit-order",
          paint: {
            "line-color": "#0754f8",
            "line-width": 3,
            "line-dasharray": [2, 2],
          },
        });
      }
      const groups = new globalThis.Map<string, Point[]>();
      points.forEach((p) => {
        const key = `${p.lat},${p.lon}`;
        groups.set(key, [...(groups.get(key) || []), p]);
      });
      pins.current = [...groups.values()].map((group) => {
        const button = document.createElement("button");
        button.className = "journey-pin";
        button.textContent = group.map((p) => p.number).join("·");
        button.setAttribute(
          "aria-label",
          group.map((p) => `${p.number}번 ${p.title}`).join(", "),
        );
        button.setAttribute(
          "aria-pressed",
          String(group.some((p) => p.activityId === selection.current)),
        );
        button.addEventListener("click", () =>
          select.current(group[0].activityId),
        );
        return {
          ids: group.map((p) => p.activityId),
          marker: new Marker({ element: button })
            .setLngLat(routeCoordinates(points)[points.indexOf(group[0])])
            .addTo(instance),
        };
      });
      fit();
    });
    const resize = new ResizeObserver(() => instance.resize());
    resize.observe(container.current);
    return () => {
      clearTimeout(timeout);
      resize.disconnect();
      instance.remove();
      map.current = null;
      pins.current = [];
    };
  }, [points]);
  useEffect(() => {
    pins.current.forEach((p) =>
      p.marker
        .getElement()
        .setAttribute("aria-pressed", String(p.ids.includes(selected))),
    );
    const point = points.find((p) => p.activityId === selected);
    if (point)
      map.current?.easeTo({
        center: routeCoordinates(points)[points.indexOf(point)],
        duration: 0,
      });
  }, [selected, points]);
  return (
    <div className="journey-map-frame">
      <div
        className="journey-map-canvas"
        ref={container}
        aria-label="번호로 연결한 방문 순서 지도"
      />
      <button className="journey-fit" onClick={fit}>
        전체 동선 맞춤
      </button>
      {error && (
        <p className="journey-map-error" role="status">
          지도를 불러오지 못했습니다. 한국어 Google 지도로 전환해 주세요.
        </p>
      )}
    </div>
  );
}
