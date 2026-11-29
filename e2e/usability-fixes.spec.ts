import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/agent", (route) => route.abort());
  await page.route("**/api/chatgpt/status", (route) =>
    route.fulfill({ json: { available: false, connected: false } }),
  );
  await page.route("**/api/place-media", (route) =>
    route.fulfill({ json: { candidates: [] } }),
  );
  await page.route("https://tiles.openfreemap.org/styles/liberty", (route) =>
    route.fulfill({
      json: {
        version: 8,
        sources: {},
        layers: [
          {
            id: "background",
            type: "background",
            paint: { "background-color": "#eee" },
          },
        ],
      },
    }),
  );
  await page.goto("/");
});

test("필수 입력 검사와 단계 이동, 항목 아래 한국어 오류", async ({ page }) => {
  await page.getByRole("button", { name: "내 여행책 만들기" }).click();
  await expect(
    page.getByText("입력하면 이 브라우저에 자동으로 보관됩니다."),
  ).toBeVisible();
  await expect(
    page.getByText("입력 내용을 이 브라우저에 자동 보관했습니다."),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "다음 단계" }).click();
  await expect(page.locator(".form-step")).toHaveText("1 / 3");
  await expect(page.locator("#error-country")).toContainText("나라");
  await expect(page.locator("#error-startDate")).toHaveText(
    "여행 시작일을 선택해 주세요.",
  );
  await expect(page.locator("#brief-country")).toBeFocused();
  await page.getByRole("button", { name: "3 예산과 확정 일정" }).click();
  await expect(page.locator(".form-step")).toHaveText("1 / 3");
  await page.locator("#brief-country").fill("일본");
  await page.locator("#brief-startDate").fill("2027-01-25");
  await page.locator("#brief-endDate").fill("2027-01-27");
  await expect(
    page.getByText("미정이면 비워 두세요. AI가 추천해 드립니다."),
  ).toBeVisible();
  await page.getByRole("button", { name: "다음 단계" }).click();
  await page.getByRole("button", { name: "다음 단계" }).click();
  await expect(page.locator(".form-step")).toHaveText("3 / 3");
  await expect(page.locator("#brief-arrival")).not.toBeVisible();
  await expect(page.locator("#brief-firstDayStart")).toBeVisible();
  await page.locator("#brief-budget").fill("0");
  await page.getByRole("button", { name: "여행 골격 제안받기" }).click();
  await expect(page.locator("#error-budget")).toBeVisible();
  await expect(page.locator("#brief-budget")).toBeFocused();
});

test("상세 문단 중복 없이 공개 장소 해설과 카페 길찾기를 제공한다", async ({
  page,
}) => {
  await page.getByRole("button", { name: /AI 실제 생성 예시/ }).click();
  const card = page
    .locator(".book-day")
    .first()
    .locator(".book-activity")
    .nth(1);
  const intro = await card.locator(".activity-summary").innerText();
  await card.locator(".reading-details > summary").click();
  await expect(card.locator(".reading-details")).not.toContainText(intro);
  const links = page
    .locator(".book-day")
    .nth(1)
    .getByRole("link", { name: /Google Maps 길찾기/ });
  await expect(links.first()).toContainText("2·3·4·5·7번");
  await expect(links.last()).toContainText("7·8번");
  await page.getByRole("tab", { name: "장소 해설", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "도린도 우에노점", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "가미나리몬", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".photo-unavailable")).toHaveCount(0);
  await expect(
    page.getByText("역사적 배경을 뒷받침하는 자료는 아직 부족합니다."),
  ).toHaveCount(0);
});

test("공개 API 설정과 로그아웃 상태는 사용 가능한 기능만 보여준다", async ({
  page,
}) => {
  await page.getByRole("button", { name: "API 키 설정" }).click();
  await expect(page.getByRole("dialog")).not.toContainText("ChatGPT 구독");
  await expect(page.getByRole("dialog")).not.toContainText("dev:local");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "내 여행책", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "로그인 링크 받기" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "계정 여행 불러오기" }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: "로그아웃" })).toHaveCount(0);
});

test("과거 날짜는 경고하고 인원보다 많은 객실은 차단한다", async ({ page }) => {
  await page.getByRole("button", { name: "내 여행책 만들기" }).click();
  await page.locator("#brief-country").fill("일본");
  await page.locator("#brief-startDate").fill("2020-01-01");
  await page.locator("#brief-endDate").fill("2020-01-03");
  await page.locator("#brief-rooms").fill("5");
  await expect(page.locator("#warning-startDate")).toContainText("과거 날짜");
  await page.getByRole("button", { name: "다음 단계" }).click();
  await expect(page.locator("#error-rooms")).toContainText("인원");
  await expect(page.locator(".form-step")).toHaveText("1 / 3");
  await page.locator("#brief-rooms").fill("1");
  await page.getByRole("button", { name: "다음 단계" }).click();
  await expect(page.locator(".form-step")).toHaveText("2 / 3");
});

test("공개 예시 본문·제목·비용과 길찾기 범위를 실제로 읽는다", async ({
  page,
}) => {
  await page.getByRole("button", { name: /AI 실제 생성 예시/ }).click();
  await expect(page.locator(".book-day > summary strong").first()).toHaveText(
    "우에노의 연못과 시장, 소바 한 그릇",
  );
  await expect(
    page.locator(".book-activity h3").filter({ hasText: "추천 후보" }),
  ).toHaveCount(0);
  await expect(
    page.locator(".activity-links").filter({ hasText: "₩0 (추정)" }),
  ).toHaveCount(0);
  const secondDay = page.locator(".book-day").nth(1);
  if ((await secondDay.getAttribute("open")) === null)
    await secondDay.locator("summary").first().click();
  await expect(secondDay.locator(".activity-summary").first()).toContainText(
    "내립니다.",
  );
  await expect(
    secondDay.getByText(/별도 방문지가 없는 휴식·숙소 내 휴식은 제외/),
  ).toBeVisible();
  await expect(
    secondDay.getByRole("link", { name: /Google Maps 길찾기/ }).first(),
  ).toContainText("2·3·4·5·7번");
});

test("읽기 위계, 일정 수와 핀 수, 즉시 지도 및 가계부 접기", async ({
  page,
}) => {
  await page.getByRole("button", { name: /AI 실제 생성 예시/ }).click();
  await expect(page.locator(".route-heading").first()).toContainText(
    "일정 6개 · 지도 연결 6개",
  );
  const sizes = await page
    .locator(".book-activity")
    .first()
    .evaluate((el) => ({
      title: parseFloat(getComputedStyle(el.querySelector("h3")!).fontSize),
      body: parseFloat(
        getComputedStyle(el.querySelector(".activity-summary")!).fontSize,
      ),
    }));
  expect(sizes.title - sizes.body).toBeGreaterThanOrEqual(5);
  await expect(
    page.locator(".book-day > summary strong").nth(2),
  ).not.toContainText("18:00");
  await page.getByRole("tab", { name: "지도·동선", exact: true }).click();
  await expect(page.locator(".journey-map-canvas")).toBeVisible();
  await expect(page.locator(".journey-route-header")).toContainText("6개 일정");
  await expect(page.locator(".journey-pin")).toHaveCount(6);
  await page.locator(".journey-days button").nth(1).click();
  await expect(page.locator(".journey-route-header")).toContainText("8개 일정");
  await expect(page.locator(".journey-stop-list")).not.toContainText(
    "OpenStreetMap",
  );
  await page.getByRole("button", { name: "가계부·정산", exact: true }).click();
  await expect(page.locator(".ledger-members")).not.toHaveAttribute("open", "");
});
