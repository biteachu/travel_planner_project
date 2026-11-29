import { expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/supabase";
import { examples } from "../src/lib/examples";
import {
  AccountConflict,
  mergeAccountTrips,
  saveAccountTrip,
  tripFingerprint,
} from "../src/lib/account-sync";

const owner = "owner-a";
const book = () => structuredClone(examples[0]);
function clientWith(
  handler: (url: URL, init: RequestInit) => Response | Promise<Response>,
) {
  return createClient<Database>(
    "https://account-test.supabase.co",
    "test-key",
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (url, init) =>
          Promise.resolve(handler(new URL(String(url)), init!)),
      },
    },
  );
}
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });

it("같은 버전 번호·시각의 서로 다른 내용을 충돌로 보존하고 반복 불러오기를 중복하지 않는다", async () => {
  const local = book(),
    remote = book();
  remote.days[0].activities[0].title = "계정 수정";
  const first = await mergeAccountTrips([local], [remote], owner);
  expect(first.conflicts).toBe(1);
  expect(first.books).toHaveLength(2);
  expect(first.books[0]).toEqual(local);
  expect(first.books[1].days[0].activities[0].title).toBe("계정 수정");
  expect(first.books[1].id).not.toBe(local.id);
  expect(
    (await mergeAccountTrips(first.books, [remote], owner)).books,
  ).toHaveLength(2);
});
it("수정하지 않은 계정본은 갱신하고 로컬 편집과 다른 계정의 기준은 보호한다", async () => {
  const local = book();
  local.accountSync = {
    ownerId: owner,
    fingerprint: await tripFingerprint(local),
  };
  const remote = book();
  remote.summary = "서버 최신";
  expect(
    (await mergeAccountTrips([local], [remote], owner)).books,
  ).toHaveLength(1);
  expect(
    (await mergeAccountTrips([local], [remote], "other")).books,
  ).toHaveLength(2);
  local.summary = "로컬 최신";
  expect(
    (await mergeAccountTrips([local], [remote], owner)).books[0].summary,
  ).toBe("로컬 최신");
});
it("현재 화면의 미보관 편집과 이미 편집한 계정 사본도 유지한다", async () => {
  const local = book(),
    active = book(),
    remote = book();
  local.accountSync = {
    ownerId: owner,
    fingerprint: await tripFingerprint(local),
  };
  active.summary = "미보관 수정";
  remote.summary = "계정 수정";
  const first = await mergeAccountTrips([local], [remote], owner, active);
  expect(first.books[0]).toEqual(local);
  first.books[1].summary = "사본 수정";
  const second = await mergeAccountTrips(first.books, [remote], owner, active);
  expect(second.books).toHaveLength(3);
  expect(second.books[1].summary).toBe("사본 수정");
});
it("기준 없는 저장·다른 계정 기준·원격 변경·원격 삭제는 쓰기 전에 차단한다", async () => {
  const base = book(),
    changed = book();
  changed.summary = "새 수정";
  const fingerprint = await tripFingerprint(base);
  for (const [remote, sync] of [
    [base, undefined],
    [base, { ownerId: "other", fingerprint }],
    [
      { ...base, summary: "다른 기기 수정" },
      { ownerId: owner, fingerprint },
    ],
    [null, { ownerId: owner, fingerprint }],
  ] as const) {
    const client = clientWith((_url, init) => {
      expect(init.method).toBe("GET");
      return json(remote ? { data: remote, updated_at: base.updatedAt } : null);
    });
    await expect(
      saveAccountTrip(client, owner, { ...changed, accountSync: sync }),
    ).rejects.toBeInstanceOf(AccountConflict);
  }
});
it("동일 내용 재저장은 쓰지 않고 비교 기준만 반환한다", async () => {
  const trip = book();
  const client = clientWith((_url, init) => {
    expect(init.method).toBe("GET");
    return json({ data: trip, updated_at: trip.updatedAt });
  });
  expect(await saveAccountTrip(client, owner, trip)).toBe(
    await tripFingerprint(trip),
  );
});
it("저장 직전 경쟁 수정은 조건부 갱신 실패로 차단한다", async () => {
  const base = book(),
    edited = book();
  edited.summary = "내 수정";
  edited.accountSync = {
    ownerId: owner,
    fingerprint: await tripFingerprint(base),
  };
  let writes = 0;
  const client = clientWith((url, init) => {
    if (init.method === "GET")
      return json({
        data: { ...base, _accountRevision: "revision-a" },
        updated_at: base.updatedAt,
      });
    writes++;
    expect(init.method).toBe("PATCH");
    expect(url.searchParams.get("owner_id")).toBe("eq.owner-a");
    expect(url.searchParams.get("data->>_accountRevision")).toBe(
      "eq.revision-a",
    );
    expect(url.searchParams.get("updated_at")).toBe(`eq.${base.updatedAt}`);
    const body = JSON.parse(String(init.body));
    expect(body.data.summary).toBe("내 수정");
    expect(body.data.accountSync).toBeUndefined();
    expect(body.data._accountRevision).not.toBe("revision-a");
    return json([]); // Another writer changed the row after the read.
  });
  await expect(saveAccountTrip(client, owner, edited)).rejects.toBeInstanceOf(
    AccountConflict,
  );
  expect(writes).toBe(1);
});
it("기존 무토큰 데이터도 조건부로 갱신하고 새 여행 ID 경쟁은 upsert하지 않는다", async () => {
  const base = book(),
    edited = book();
  edited.summary = "내 수정";
  edited.accountSync = {
    ownerId: owner,
    fingerprint: await tripFingerprint(base),
  };
  const client = clientWith((url, init) => {
    if (init.method === "GET")
      return json({ data: base, updated_at: base.updatedAt });
    expect(url.searchParams.get("data->>_accountRevision")).toBe("is.null");
    return json([{ id: base.id }]);
  });
  expect(await saveAccountTrip(client, owner, edited)).toBe(
    await tripFingerprint(edited),
  );
  const racing = clientWith((_url, init) => {
    if (init.method === "GET") return json(null);
    expect(new Headers(init.headers).get("prefer") || "").not.toContain(
      "merge-duplicates",
    );
    return json({ code: "23505", message: "duplicate" }, 409);
  });
  await expect(saveAccountTrip(racing, owner, base)).rejects.toBeInstanceOf(
    AccountConflict,
  );
});
