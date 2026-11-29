import { it, expect, vi, afterEach } from "vitest";
import { NextRequest } from "next/server";
vi.mock("../src/lib/agents", async () => ({
  stageSchema: (await import("zod")).z.enum(["check"]),
  runAgent: vi.fn(async () => ({ connected: true })),
}));
vi.mock("../src/lib/agent-limit", () => ({
  acquireAgentPermit: async () => async () => {},
  LimiterUnavailable: class extends Error {},
}));
import { POST } from "../src/app/api/agent/route";
afterEach(() => vi.unstubAllEnvs());
it("accepts only the configured PC loopback origin when Next normalizes the hostname", async () => {
  vi.stubEnv("TRAVEL_LOCAL_CHATGPT", "1");
  vi.stubEnv("VERCEL", "");
  const request = (origin: string) =>
    new NextRequest("http://localhost:3417/api/agent", {
      method: "POST",
      headers: {
        origin,
        host: "127.0.0.1:3417",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        key: "test-key-not-real",
        stage: "check",
        payload: {},
      }),
    });
  expect((await POST(request("http://127.0.0.1:3417"))).status).toBe(200);
  expect((await POST(request("https://unrelated.example"))).status).toBe(403);
  vi.stubEnv("VERCEL", "1");
  expect((await POST(request("http://127.0.0.1:3417"))).status).toBe(403);
});
