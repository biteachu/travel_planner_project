"use client";
import { useEffect, useRef, useState } from "react";
import type { Trip } from "../lib/trip";
import {
  activityPhoto,
  photoSchema,
  visualsSchema,
  type Visuals,
} from "../lib/guide-visuals";

export function PlacePhotoEnrichment({
  trip,
  onChange,
  onComplete,
}: {
  trip: Trip;
  onChange: (update: (previous: Visuals) => Visuals) => void;
  onComplete?: () => boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const controller = useRef<AbortController | null>(null);
  const guideSignature = (trip.placeGuides || [])
    .map(
      (g) =>
        `${g.activityId}:${g.name}:${g.searchNames?.join()}:${g.placeCity}`,
    )
    .concat(
      trip.days.flatMap((d) =>
        d.activities.map(
          (a) =>
            `${a.id}:${a.title}:${a.placeName || ""}:${a.searchNames?.join()}`,
        ),
      ),
    )
    .join("|");
  useEffect(() => {
    if (!trip.isExample && guideSignature && !controller.current)
      void collect();
    return () => {
      controller.current?.abort();
      controller.current = null;
    };
    // A completed/newly enriched book gets matching place photos without another AI call.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip.id, guideSignature]);
  async function reconnect() {
    const ctrl = new AbortController();
    controller.current = ctrl;
    setBusy(true);
    let visuals = trip.visuals || { photos: [], places: [] };
    try {
      for (const [index, day] of trip.days.entries()) {
        setMessage(
          `사진·지도 다시 연결 중 · ${index + 1}/${trip.days.length}일`,
        );
        const response = await fetch("/api/place-media", {
          method: "POST",
          signal: ctrl.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mediaDay: day,
            visuals,
            placeGuides: trip.placeGuides,
          }),
        });
        if (!response.ok) throw new Error("MEDIA_FAILED");
        visuals = visualsSchema.parse((await response.json()).visuals);
        const resolved = visuals;
        onChange(() => resolved);
      }
      const activities = trip.days.flatMap((d) => d.activities);
      const ids = new Set(activities.map((a) => a.id));
      const photos = visuals.photos.filter(
        (p) => p.activityId && ids.has(p.activityId),
      );
      const pins = visuals.places.filter((p) => ids.has(p.activityId));
      onComplete?.();
      setMessage(
        `일정 ${activities.length}개 · 지도 ${pins.length}개 · 장소 사진 ${photos.filter((p) => !p.contextual).length}개 · 주변 참고 사진 ${photos.filter((p) => p.contextual).length}개. 미확보 항목은 사진·지도 보완에서 확인해 주세요.`,
      );
    } catch {
      if (controller.current === ctrl)
        setMessage(
          "사진·지도 연결을 마치지 못했습니다. 이미 연결한 자료는 유지되며 다시 시도할 수 있습니다.",
        );
    } finally {
      if (controller.current === ctrl) {
        setBusy(false);
        controller.current = null;
      }
    }
  }
  async function collect() {
    const ctrl = new AbortController();
    controller.current = ctrl;
    setBusy(true);
    let added = 0,
      failed = 0;
    const targets = trip.days
      .flatMap((day) =>
        day.activities
          .filter(
            (a) =>
              a.kind !== "이동" &&
              (!activityPhoto(trip, a.id, a.title, day.city) ||
                activityPhoto(trip, a.id, a.title, day.city)?.contextual ===
                  true),
          )
          .map((a) => ({ a, city: day.city })),
      )
      .slice(0, 90);
    const cache = new Map<string, unknown[]>();
    try {
      for (const [index, { a, city }] of targets.entries()) {
        ctrl.signal.throwIfAborted();
        setMessage(
          `장소 사진 확인 중 · ${index + 1}/${targets.length} · ${a.title}`,
        );
        const guide = trip.placeGuides?.find(
          (g) => g.activityId === a.id && g.activityTitle === a.title,
        );
        // Narrative titles can resolve to a nearby station rather than the venue.
        // Only curate-provided canonical names are safe enough for automatic photos.
        const query = (guide?.name || a.placeName || "").trim().slice(0, 250);
        if (!query) continue;
        const searchCity = guide?.placeCity || a.placeCity || city;
        const aliases = [
          ...new Set([...(guide?.searchNames || []), ...(a.searchNames || [])]),
        ].slice(0, 3);
        const cacheKey = `${searchCity}:${query}:${aliases.join()}`;
        try {
          let matches = cache.get(cacheKey);
          if (!matches) {
            const response = await fetch("/api/place-media", {
              method: "POST",
              signal: ctrl.signal,
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                query,
                city: searchCity,
                aliases,
                route: true,
                photos: true,
              }),
            });
            if (!response.ok) throw new Error("PHOTO_LOOKUP_FAILED");
            matches = (await response.json()).candidates || [];
            cache.set(cacheKey, matches!);
          }
          const photo = photoSchema.safeParse(
            (matches?.[0] as { photo?: unknown } | undefined)?.photo,
          );
          if (photo.success) {
            ctrl.signal.throwIfAborted();
            onChange((previous) => ({
              ...previous,
              photos: [
                ...previous.photos.filter((p) => p.activityId !== a.id),
                {
                  ...photo.data,
                  city,
                  activityId: a.id,
                  activityTitle: a.title,
                },
              ].slice(0, 120),
            }));
            added++;
          }
        } catch {
          if (ctrl.signal.aborted) throw new Error("CANCELLED");
          failed++;
        }
      }
      const saved = added > 0 && onComplete?.();
      setMessage(
        `${added}개 일정에 사진을 연결했습니다. ${targets.length - added}개는 정확한 장소 사진을 확보하지 못했습니다.${failed ? ` 그중 ${failed}개 조회는 실패했습니다.` : ""} ${saved ? "사진까지 브라우저에 자동 보관했습니다." : "새 사진은 ‘보관’을 눌러 저장할 수 있습니다."} 찾지 못한 장소는 ‘사진·지도 보완’에서 확인해 주세요.`,
      );
    } catch {
      if (controller.current === ctrl)
        setMessage(
          `사진 찾기를 중단했습니다. 연결한 ${added}개 사진은 유지됩니다.`,
        );
    } finally {
      if (controller.current === ctrl) {
        setBusy(false);
        controller.current = null;
      }
    }
  }
  return (
    <div className="photo-enrichment">
      <div>
        <strong>여정의 풍경을 채워 보세요</strong>
        <p>
          명확한 장소명이 있는 일정에서 사진을 찾습니다. 기존 여행책은 먼저
          내용을 보강하거나 ‘사진·지도 보완’에서 직접 선택해 주세요. 사진 검색은
          AI 키 없이 사용할 수 있습니다.
        </p>
      </div>
      <button className="secondary" disabled={busy} onClick={collect}>
        장소별 사진 채우기
      </button>
      <button className="secondary" disabled={busy} onClick={reconnect}>
        사진·지도 다시 연결
      </button>
      {busy && (
        <button
          className="text-button"
          onClick={() => controller.current?.abort()}
        >
          사진 찾기 중단
        </button>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
