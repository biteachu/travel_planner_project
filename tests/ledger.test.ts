import { expect, test } from "vitest";
import {
  ledgerSchema,
  settleLedger,
  type Expense,
  type Ledger,
} from "../src/lib/ledger";
import { tripSchema } from "../src/lib/trip";
import { examples } from "../src/lib/examples";
import { runAgent } from "../src/lib/agents";
import type { z } from "zod";
const members = [
  { id: "a", name: "가" },
  { id: "b", name: "나" },
  { id: "c", name: "다" },
];
test("actual expenses and companion names are not sent to the planning model", async () => {
  const trip = {
    ...examples[0],
    ledger: {
      members: [{ id: "private", name: "PRIVATE_COMPANION" }],
      expenses: [],
    },
  };
  let modelInput: unknown;
  const session = {
    check: async () => ({ connected: true, provider: "test", model: "test" }),
    generate: async <T>(
      _system: string,
      data: unknown,
      schema: z.ZodType<T>,
    ) => {
      modelInput = data;
      return schema.parse({ warnings: [], tips: [] });
    },
  };
  const result = await runAgent(
    "",
    "budget",
    { trip },
    new AbortController().signal,
    session,
  );
  expect(JSON.stringify(modelInput)).not.toContain("PRIVATE_COMPANION");
  expect((result as { result: typeof trip }).result.ledger).toEqual(
    trip.ledger,
  );
});
const expense: Expense = {
  id: "one",
  date: "2027-01-01",
  title: "저녁",
  category: "식비",
  amount: 30000,
  currency: "KRW",
  payerId: "a",
  participantIds: ["a", "b"],
};
test("excluded companions owe nothing, including a payer who did not participate", () => {
  const result = settleLedger({ members, expenses: [expense] })[0];
  expect(result.balances.map((m) => m.share)).toEqual([15000, 15000, 0]);
  expect(result.transfers).toEqual([{ from: "b", to: "a", amount: 15000 }]);
  const paidForOthers = settleLedger({
    members,
    expenses: [{ ...expense, payerId: "c" }],
  })[0];
  expect(paidForOthers.balances[2]).toMatchObject({
    share: 0,
    paid: 30000,
    balance: 30000,
  });
  expect(paidForOthers.transfers).toEqual([
    { from: "a", to: "c", amount: 15000 },
    { from: "b", to: "c", amount: 15000 },
  ]);
});
test("remainder is deterministic, currency totals stay separate and transfers settle exactly", () => {
  const ledger: Ledger = {
    members,
    expenses: [
      { ...expense, amount: 10000, participantIds: ["c", "b", "a"] },
      {
        ...expense,
        id: "usd",
        currency: "USD",
        amount: 10,
        participantIds: ["a", "b", "c"],
        payerId: "b",
      },
    ],
  };
  const results = settleLedger(ledger);
  expect(results.map((r) => r.total)).toEqual([10000, 10]);
  expect(results[0].balances.map((m) => m.share)).toEqual([3334, 3333, 3333]);
  expect(results[1].balances.map((m) => m.share)).toEqual([3.34, 3.33, 3.33]);
  for (const result of results) {
    const net = new Map(
      result.balances.map((m) => [m.id, Math.round(m.balance * 100)]),
    );
    for (const t of result.transfers) {
      net.set(t.from, net.get(t.from)! + Math.round(t.amount * 100));
      net.set(t.to, net.get(t.to)! - Math.round(t.amount * 100));
    }
    expect([...net.values()]).toEqual([0, 0, 0]);
  }
});
test("solo trips have categories without transfers", () => {
  const result = settleLedger({
    members: members.slice(0, 1),
    expenses: [{ ...expense, participantIds: ["a"] }],
  })[0];
  expect(result.total).toBe(30000);
  expect(result.transfers).toEqual([]);
  expect(result.categories.find((c) => c.name === "식비")?.amount).toBe(30000);
});
test("invalid participants, negative or fractional minor units and duplicate IDs are rejected", () => {
  for (const change of [
    { participantIds: [] },
    { participantIds: ["a", "a"] },
    { participantIds: ["missing"] },
    { payerId: "missing" },
    { amount: -1 },
    { amount: 0 },
    { amount: 1.1 },
    { currency: "USD", amount: 0.001 },
    { date: "2027-02-30" },
  ])
    expect(
      ledgerSchema.safeParse({ members, expenses: [{ ...expense, ...change }] })
        .success,
    ).toBe(false);
  expect(
    ledgerSchema.safeParse({ members, expenses: [expense, expense] }).success,
  ).toBe(false);
});
test("old trips remain compatible and ledger survives JSON schema round-trip", () => {
  expect(tripSchema.parse(examples[0]).ledger).toBeUndefined();
  const ledger = { members, expenses: [expense] };
  expect(
    tripSchema.parse(JSON.parse(JSON.stringify({ ...examples[0], ledger })))
      .ledger,
  ).toEqual(ledger);
});
