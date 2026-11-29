import { test, expect } from "@playwright/test";
import { examples } from "../src/lib/examples";

test.skip(
  process.env.RUN_ACCOUNT_MOCK !== "1",
  "Requires the documented mock-account dev server",
);

test.beforeEach(async ({ page }) => {
  await page.route("**/api/agent", (route) => route.abort());
  await page.route("**/api/place-media", (route) =>
    route.fulfill({ json: { candidates: [] } }),
  );
  await page.addInitScript((trips) => {
    localStorage.setItem("travel-books-v1", JSON.stringify(trips));
    localStorage.setItem(
      "sb-account-test-auth-token",
      JSON.stringify({
        access_token: "mock-access-token",
        refresh_token: "mock-refresh-token",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        token_type: "bearer",
        user: { id: "test-owner" },
      }),
    );
  }, examples);
  await page.route("https://account-test.supabase.co/auth/v1/user", (route) =>
    route.fulfill({
      json: { id: "test-owner", email: "test@example.invalid" },
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "내 여행책", exact: true }).click();
});

test("충돌 후 사본 저장은 계정 원본을 유지하고 이후 정상 수정 저장을 허용한다", async ({
  page,
}) => {
  const remote = structuredClone(examples[0]);
  remote.summary = "다른 기기 수정";
  const rows = new Map<
    string,
    { data: typeof remote & { _accountRevision?: string }; updated_at: string }
  >([[remote.id, { data: remote, updated_at: remote.updatedAt }]]);
  await page.route(
    "https://account-test.supabase.co/rest/v1/trips**",
    async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const id = url.searchParams.get("id")?.slice(3);
      if (request.method() === "GET")
        return route.fulfill({
          json: id ? rows.get(id) || null : [...rows.values()],
        });
      const body = request.postDataJSON();
      if (request.method() === "POST") {
        expect(rows.has(body.id)).toBe(false);
        rows.set(body.id, body);
        return route.fulfill({ status: 201, json: [] });
      }
      expect(request.method()).toBe("PATCH");
      expect(url.searchParams.get("data->>_accountRevision")).toBe(
        `eq.${rows.get(body.id)!.data._accountRevision}`,
      );
      rows.set(body.id, body);
      return route.fulfill({ json: [{ id: body.id }] });
    },
  );
  await page
    .getByRole("button")
    .filter({ has: page.getByText(remote.title, { exact: true }) })
    .click();
  await page.getByText("보관·다운로드", { exact: true }).click();
  await page.getByRole("button", { name: "계정에 저장", exact: true }).click();
  await page
    .getByRole("button", { name: "현재 수정본을 사본으로 계정에 저장" })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "별도 사본" }),
  ).toBeVisible();
  expect(rows.size).toBe(2);
  expect(rows.get(remote.id)!.data.summary).toBe("다른 기기 수정");
  await page.getByRole("button", { name: "일정 다듬기", exact: true }).click();
  await page
    .getByLabel("활동 1 이름", { exact: true })
    .fill("사본의 추가 수정");
  await page.getByRole("button", { name: "계정에 저장", exact: true }).click();
  await expect
    .poll(() =>
      [...rows.values()].some(
        (r) => r.data.days[0].activities[0].title === "사본의 추가 수정",
      ),
    )
    .toBe(true);
  expect(rows.get(remote.id)!.data.summary).toBe("다른 기기 수정");
  expect(rows.size).toBe(2);
});

test("옛 백업을 같은 ID로 열어도 직전 화면의 계정 기준을 물려받지 않는다", async ({
  page,
}) => {
  const remote = structuredClone(examples[0]);
  let writes = 0;
  await page.route(
    "https://account-test.supabase.co/rest/v1/trips**",
    (route) => {
      if (route.request().method() !== "GET") {
        writes++;
        return route.fulfill({ json: [{ id: remote.id }] });
      }
      return route.fulfill({
        json: { data: remote, updated_at: remote.updatedAt },
      });
    },
  );
  const open = async () => {
    await page
      .getByRole("button")
      .filter({ has: page.getByText(remote.title, { exact: true }) })
      .click();
    await page.getByText("보관·다운로드", { exact: true }).click();
  };
  await open();
  await page.getByRole("button", { name: "계정에 저장", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "계정에 여행을 저장" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "내 여행책", exact: true }).click();
  const backup = { ...remote, summary: "동기화 기준 없는 이전 백업" };
  await page
    .locator('input[type="file"]')
    .setInputFiles({
      name: "old.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(backup)),
    });
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem("travel-books-v1")!)[0].summary,
      ),
    )
    .toBe(backup.summary);
  await open();
  await page.getByRole("button", { name: "계정에 저장", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "덮어쓰지 않았습니다" }),
  ).toBeVisible();
  expect(writes).toBe(0);
});

test("계정 불러오기는 기존 로컬 수정본과 계정본을 모두 보존한다", async ({
  page,
}) => {
  const remote = structuredClone(examples[0]);
  remote.days[0].activities[0].title = "다른 기기에서 수정한 일정";
  await page.route(
    "https://account-test.supabase.co/rest/v1/trips**",
    (route) =>
      route.fulfill({ json: [{ data: remote, updated_at: remote.updatedAt }] }),
  );
  await page.getByRole("button", { name: "계정 여행 불러오기" }).click();
  await expect
    .poll(async () =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem("travel-books-v1")!).length,
      ),
    )
    .toBe(3);
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("travel-books-v1")!),
  );
  expect(
    saved.find((t: { id: string }) => t.id === examples[0].id).days[0]
      .activities[0].title,
  ).toBe(examples[0].days[0].activities[0].title);
  expect(
    saved.some(
      (t: typeof remote) =>
        t.id !== remote.id &&
        t.days[0].activities[0].title === "다른 기기에서 수정한 일정",
    ),
  ).toBe(true);
  // Repeating the same import must not keep adding copies.
  await page.getByRole("button", { name: "계정 여행 불러오기" }).click();
  await expect(
    page.getByRole("button", { name: "계정 여행 불러오기" }),
  ).toBeEnabled();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("travel-books-v1")!).length,
    ),
  ).toBe(3);
});

test("기준을 모르는 계정 수정본은 저장으로 덮어쓰지 않는다", async ({
  page,
}) => {
  const remote = structuredClone(examples[0]);
  remote.days[0].activities[0].title = "계정에만 있는 수정";
  let writes = 0;
  await page.route(
    "https://account-test.supabase.co/rest/v1/trips**",
    (route) => {
      if (route.request().method() !== "GET") writes++;
      return route.fulfill({
        json: { data: remote, updated_at: remote.updatedAt },
      });
    },
  );
  await page
    .getByRole("button")
    .filter({ has: page.getByText(examples[0].title, { exact: true }) })
    .click();
  await page.getByText("보관·다운로드", { exact: true }).click();
  await page.getByRole("button", { name: "계정에 저장", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "덮어쓰지 않았습니다" }),
  ).toBeVisible();
  expect(writes).toBe(0);
});

test("계정 불러오기 중 보관한 사본은 늦은 응답에도 유지된다", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started!: () => void;
  const requested = new Promise<void>((resolve) => {
    started = resolve;
  });
  await page.route(
    "https://account-test.supabase.co/rest/v1/trips**",
    async (route) => {
      started();
      await gate;
      await route.fulfill({ json: [{ data: examples[0] }] });
    },
  );
  await page.getByRole("button", { name: "계정 여행 불러오기" }).click();
  await requested;
  await expect(
    page.getByRole("button", { name: "계정 여행 불러오기" }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: `${examples[0].title} 복제`, exact: true })
    .click();
  release();
  await expect(
    page.getByRole("alert").filter({ hasText: "현재 내용을 유지했습니다" }),
  ).toBeVisible();
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("travel-books-v1")!),
  );
  expect(saved).toHaveLength(3);
  expect(saved.some((t: { title: string }) => t.title.endsWith("(사본)"))).toBe(
    true,
  );
});

test("계정 삭제 응답은 그동안 연 다른 여행과 새 사본을 지우지 않는다", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started!: () => void;
  const requested = new Promise<void>((resolve) => {
    started = resolve;
  });
  await page.route(
    "https://account-test.supabase.co/rest/v1/trips**",
    async (route) => {
      started();
      await gate;
      await route.fulfill({ status: 204 });
    },
  );
  page.on("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", {
      name: `${examples[0].title} 계정에서도 삭제`,
      exact: true,
    })
    .click();
  await requested;
  await page
    .getByRole("button", { name: `${examples[1].title} 복제`, exact: true })
    .click();
  await page
    .getByRole("button")
    .filter({ has: page.getByText(examples[1].title, { exact: true }) })
    .click();
  release();
  await expect(
    page.getByText(
      "계정의 여행·버전 기록과 이 브라우저의 보관본을 삭제했습니다.",
      { exact: false },
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: examples[1].title }).first(),
  ).toBeVisible();
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("travel-books-v1")!),
  );
  expect(saved).toHaveLength(2);
  expect(saved.some((t: { id: string }) => t.id === examples[0].id)).toBe(
    false,
  );
});

test("계정 저장 중 추가 편집은 현재 화면에 남고 저장 시점을 안내한다", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started!: () => void;
  const requested = new Promise<void>((resolve) => {
    started = resolve;
  });
  let payload: { data: (typeof examples)[number] } | undefined;
  await page.route(
    "https://account-test.supabase.co/rest/v1/trips**",
    async (route) => {
      if (route.request().method() === "GET")
        return route.fulfill({ json: null });
      payload = route.request().postDataJSON();
      started();
      await gate;
      await route.fulfill({ status: 201, json: [] });
    },
  );
  await page
    .getByRole("button")
    .filter({ has: page.getByText(examples[0].title, { exact: true }) })
    .click();
  await page.getByText("보관·다운로드", { exact: true }).click();
  await page.getByRole("button", { name: "계정에 저장", exact: true }).click();
  await requested;
  await page.getByRole("button", { name: "일정 다듬기", exact: true }).click();
  await page
    .getByLabel("활동 1 이름", { exact: true })
    .fill("저장 요청 뒤의 편집");
  release();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "그 뒤의 편집 내용은 다시 저장" }),
  ).toBeVisible();
  await expect(page.getByLabel("활동 1 이름", { exact: true })).toHaveValue(
    "저장 요청 뒤의 편집",
  );
  expect(payload?.data.days[0].activities[0].title).toBe(
    examples[0].days[0].activities[0].title,
  );
});

test("계정 삭제 중 같은 여행을 수정해 보관하면 새 로컬 수정본은 유지한다", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started!: () => void;
  const requested = new Promise<void>((resolve) => {
    started = resolve;
  });
  await page.route(
    "https://account-test.supabase.co/rest/v1/trips**",
    async (route) => {
      started();
      await gate;
      await route.fulfill({ status: 204 });
    },
  );
  page.on("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", {
      name: `${examples[0].title} 계정에서도 삭제`,
      exact: true,
    })
    .click();
  await requested;
  await page
    .getByRole("button")
    .filter({ has: page.getByText(examples[0].title, { exact: true }) })
    .click();
  await page.getByRole("button", { name: "일정 다듬기", exact: true }).click();
  await page
    .getByLabel("활동 1 이름", { exact: true })
    .fill("삭제 요청 뒤의 편집");
  await page.getByText("보관·다운로드", { exact: true }).click();
  await page
    .getByRole("button", { name: "이 브라우저에 보관", exact: true })
    .click();
  release();
  await expect(
    page.getByRole("status").filter({ hasText: "브라우저 수정본은 유지" }),
  ).toBeVisible();
  await expect(page.getByLabel("활동 1 이름", { exact: true })).toHaveValue(
    "삭제 요청 뒤의 편집",
  );
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("travel-books-v1")!),
  );
  expect(
    saved.find((t: { id: string }) => t.id === examples[0].id).days[0]
      .activities[0].title,
  ).toBe("삭제 요청 뒤의 편집");
});
