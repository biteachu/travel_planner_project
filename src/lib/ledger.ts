import { z } from "zod";
export const currencies = ["KRW", "JPY", "USD", "EUR", "TRY"] as const;
export const expenseCategories = [
  "식비",
  "교통",
  "숙박",
  "체험",
  "쇼핑",
  "기타",
] as const;
const id = z.string().min(1).max(100);
export const currencyScale = (currency: string) =>
  ["KRW", "JPY"].includes(currency) ? 1 : 100;
export const expenseSchema = z
  .object({
    id,
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine((v) => {
        const d = new Date(v);
        return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
      }),
    title: z.string().trim().min(1).max(200),
    category: z.enum(expenseCategories),
    currency: z.enum(currencies),
    amount: z.number().positive().max(1e9),
    payerId: id,
    participantIds: z.array(id).min(1).max(30),
  })
  .superRefine((e, ctx) => {
    if (new Set(e.participantIds).size !== e.participantIds.length)
      ctx.addIssue({ code: "custom", message: "참여자가 중복되었습니다." });
    const minor = e.amount * currencyScale(e.currency);
    if (Math.abs(minor - Math.round(minor)) > 0.00001)
      ctx.addIssue({
        code: "custom",
        message: "원·엔은 정수, 다른 통화는 소수 둘째 자리까지 입력하세요.",
      });
  });
export const ledgerSchema = z
  .object({
    members: z
      .array(z.object({ id, name: z.string().trim().min(1).max(40) }))
      .min(1)
      .max(30),
    expenses: z.array(expenseSchema).max(2000),
  })
  .superRefine((ledger, ctx) => {
    const ids = new Set(ledger.members.map((m) => m.id));
    if (
      ids.size !== ledger.members.length ||
      new Set(ledger.members.map((m) => m.name)).size !== ledger.members.length
    )
      ctx.addIssue({
        code: "custom",
        message: "동행인의 이름과 식별자는 중복할 수 없습니다.",
      });
    if (
      new Set(ledger.expenses.map((e) => e.id)).size !== ledger.expenses.length
    )
      ctx.addIssue({
        code: "custom",
        message: "지출 식별자가 중복되었습니다.",
      });
    if (
      ledger.expenses.some(
        (e) => !ids.has(e.payerId) || e.participantIds.some((p) => !ids.has(p)),
      )
    )
      ctx.addIssue({
        code: "custom",
        message: "지출에 없는 동행인이 지정되었습니다.",
      });
  });
export type Ledger = z.infer<typeof ledgerSchema>;
export type Expense = z.infer<typeof expenseSchema>;
export function initialLedger(people: number): Ledger {
  return {
    members: Array.from(
      { length: Math.max(1, Math.min(30, people)) },
      (_, i) => ({
        id: `member-${i + 1}`,
        name: people === 1 ? "나" : `여행자 ${i + 1}`,
      }),
    ),
    expenses: [],
  };
}
export function settleLedger(input: Ledger) {
  const ledger = ledgerSchema.parse(input);
  return currencies
    .filter((currency) => ledger.expenses.some((e) => e.currency === currency))
    .map((currency) => {
      const scale = currencyScale(currency);
      const balances = ledger.members.map((member) => ({
        ...member,
        paid: 0,
        share: 0,
        balance: 0,
      }));
      const categories = Object.fromEntries(
        expenseCategories.map((c) => [c, 0]),
      ) as Record<(typeof expenseCategories)[number], number>;
      let total = 0;
      for (const e of ledger.expenses.filter((e) => e.currency === currency)) {
        const amount = Math.round(e.amount * scale);
        total += amount;
        categories[e.category] += amount;
        balances.find((m) => m.id === e.payerId)!.paid += amount;
        const participants = balances.filter((m) =>
          e.participantIds.includes(m.id),
        );
        participants.forEach(
          (m, i) =>
            (m.share +=
              Math.floor(amount / participants.length) +
              (i < amount % participants.length ? 1 : 0)),
        );
      }
      balances.forEach((m) => (m.balance = m.paid - m.share));
      const debtors = balances
        .filter((m) => m.balance < 0)
        .map((m) => ({ id: m.id, left: -m.balance }));
      const creditors = balances
        .filter((m) => m.balance > 0)
        .map((m) => ({ id: m.id, left: m.balance }));
      const transfers: { from: string; to: string; amount: number }[] = [];
      let i = 0,
        j = 0;
      while (i < debtors.length && j < creditors.length) {
        const amount = Math.min(debtors[i].left, creditors[j].left);
        transfers.push({
          from: debtors[i].id,
          to: creditors[j].id,
          amount: amount / scale,
        });
        debtors[i].left -= amount;
        creditors[j].left -= amount;
        if (!debtors[i].left) i++;
        if (!creditors[j].left) j++;
      }
      return {
        currency,
        total: total / scale,
        categories: Object.entries(categories).map(([name, amount]) => ({
          name,
          amount: amount / scale,
        })),
        balances: balances.map((m) => ({
          ...m,
          paid: m.paid / scale,
          share: m.share / scale,
          balance: m.balance / scale,
        })),
        transfers,
      };
    });
}
