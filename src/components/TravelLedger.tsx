"use client";
import { useState } from "react";
import {
  currencies,
  expenseCategories,
  initialLedger,
  ledgerSchema,
  settleLedger,
  type Expense,
  type Ledger,
} from "../lib/ledger";
import { money, type Trip } from "../lib/trip";
import { AmountInput } from "./AmountInput";

export function TravelLedger({
  trip,
  onChange,
}: {
  trip: Trip;
  onChange: (ledger: Ledger) => boolean;
}) {
  const ledger = trip.ledger ?? initialLedger(trip.brief.people);
  const [memberName, setMemberName] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [deleted, setDeleted] = useState<Expense | null>(null);
  const empty = () => ({
    id: "",
    date: trip.brief.startDate,
    title: "",
    category: "식비" as Expense["category"],
    currency: trip.brief.currency,
    amount: "",
    payerId: ledger.members[0].id,
    participantIds: ledger.members.map((m) => m.id),
  });
  const [form, setForm] = useState(empty);
  const summaries = settleLedger(ledger);
  const name = (id: string) =>
    ledger.members.find((m) => m.id === id)?.name ?? "";
  function commit(next: Ledger) {
    const parsed = ledgerSchema.safeParse(next);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError(
        issue.code === "custom"
          ? issue.message
          : issue.path.includes("members")
            ? "동행인 이름을 1~40자로 입력해 주세요."
            : "날짜·항목·0보다 큰 금액과 참여자를 확인해 주세요. 금액은 최대 1,000,000,000까지 입력할 수 있습니다.",
      );
      return false;
    }
    if (!onChange(parsed.data)) {
      setError(
        "저장하지 못했습니다. 입력 내용을 유지했습니다. 저장 공간을 확인해 주세요.",
      );
      return false;
    }
    setError("");
    setStatus(
      "이 브라우저에 가계부를 저장했습니다. 다른 기기에서 보려면 상단의 계정 저장을 눌러 주세요.",
    );
    return true;
  }
  function submit(event: React.FormEvent) {
    event.preventDefault();
    const expense = {
      ...form,
      id: form.id || crypto.randomUUID(),
      amount: form.amount === "" ? NaN : Number(form.amount),
    };
    const next = {
      ...ledger,
      expenses: form.id
        ? ledger.expenses.map((e) => (e.id === form.id ? expense : e))
        : [...ledger.expenses, expense],
    };
    if (commit(next)) setForm(empty());
  }
  return (
    <section className="travel-ledger" aria-label="여행 가계부">
      <header className="ledger-heading">
        <div>
          <span className="journey-eyebrow">TRAVEL WALLET</span>
          <h1>여행 가계부</h1>
          <p>계획한 예산과 따로, 실제 쓴 돈을 기록하세요.</p>
        </div>
        <span>
          {ledger.members.length === 1
            ? "나의 여행 경비"
            : `${ledger.members.length}명의 공동 경비`}
        </span>
      </header>
      <details className="ledger-members" open={!trip.ledger}>
        <summary>
          동행인 관리 · {ledger.members.map((m) => m.name).join(", ")}
        </summary>
        <p className="quiet-note">
          이름은 구분하기 쉽게 바꿀 수 있습니다. 이미 지출에 연결된 동행인은
          기록 보호를 위해 삭제할 수 없습니다.
        </p>
        {ledger.members.map((m) => (
          <div className="ledger-member" key={m.id}>
            <label>
              동행인 이름
              <input
                aria-label={`${m.name} 이름`}
                maxLength={40}
                defaultValue={m.name}
                key={`${m.id}-${m.name}`}
                onBlur={(e) => {
                  const nextName = e.target.value.trim();
                  if (nextName === m.name) return;
                  if (
                    !commit({
                      ...ledger,
                      members: ledger.members.map((x) =>
                        x.id === m.id ? { ...x, name: nextName } : x,
                      ),
                    })
                  )
                    e.target.value = m.name;
                }}
              />
            </label>
            <button
              type="button"
              className="text-button"
              disabled={
                ledger.members.length === 1 ||
                ledger.expenses.some(
                  (e) => e.payerId === m.id || e.participantIds.includes(m.id),
                )
              }
              onClick={() => {
                const members = ledger.members.filter((x) => x.id !== m.id);
                if (commit({ ...ledger, members }))
                  setForm({
                    ...form,
                    payerId:
                      form.payerId === m.id ? members[0].id : form.payerId,
                    participantIds: form.participantIds.filter(
                      (id) => id !== m.id,
                    ),
                  });
              }}
            >
              삭제
            </button>
          </div>
        ))}
        <div className="ledger-member">
          <label>
            새 동행인
            <input
              value={memberName}
              maxLength={40}
              onChange={(e) => setMemberName(e.target.value)}
              placeholder="이름 또는 별명"
            />
          </label>
          <button
            className="secondary"
            disabled={ledger.members.length >= 30}
            onClick={() => {
              const member = {
                id: crypto.randomUUID(),
                name: memberName.trim(),
              };
              if (commit({ ...ledger, members: [...ledger.members, member] })) {
                setMemberName("");
                setForm({
                  ...form,
                  participantIds: [...form.participantIds, member.id],
                });
              }
            }}
          >
            동행인 추가
          </button>
        </div>
      </details>
      {status && (
        <p role="status" className="quiet-note">
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="ledger-error">
          {error}
        </p>
      )}
      <div className="ledger-layout">
        <form className="ledger-entry" onSubmit={submit}>
          <h2>{form.id ? "지출 수정" : "지출 기록"}</h2>
          <div className="form-grid">
            <label>
              날짜
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </label>
            <label>
              카테고리
              <select
                aria-label="카테고리"
                value={form.category}
                onChange={(e) =>
                  setForm({
                    ...form,
                    category: e.target.value as Expense["category"],
                  })
                }
              >
                {expenseCategories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="full">
              지출 항목
              <input
                required
                maxLength={200}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="예: 저녁 식사, 공항 버스"
              />
            </label>
            <label>
              지출 금액
              <AmountInput
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="0"
              />
            </label>
            <label>
              지출 통화
              <select
                aria-label="지출 통화"
                value={form.currency}
                onChange={(e) =>
                  setForm({
                    ...form,
                    currency: e.target.value as Expense["currency"],
                  })
                }
              >
                {currencies.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="full">
              결제한 사람
              <select
                aria-label="결제한 사람"
                value={form.payerId}
                onChange={(e) => setForm({ ...form, payerId: e.target.value })}
              >
                {ledger.members.map((m) => (
                  <option value={m.id} key={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <fieldset className="ledger-participants">
            <legend>이 지출에 참여한 사람</legend>
            <p>
              참여하지 않은 사람의 체크를 해제하세요. 선택한 사람끼리만
              나눕니다.
            </p>
            {ledger.members.map((m) => (
              <label key={m.id}>
                <input
                  type="checkbox"
                  checked={form.participantIds.includes(m.id)}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      participantIds: e.target.checked
                        ? [...form.participantIds, m.id]
                        : form.participantIds.filter((id) => id !== m.id),
                    })
                  }
                />
                {m.name}
              </label>
            ))}
            <small>
              {form.participantIds.length}명 분담 · 결제자는 참여 여부와
              관계없이 대신 결제할 수 있습니다.
            </small>
          </fieldset>
          <div className="ledger-actions">
            <button className="primary" type="submit">
              {form.id ? "수정 저장" : "지출 추가"}
            </button>
            {form.id && (
              <button
                type="button"
                className="secondary"
                onClick={() => setForm(empty())}
              >
                수정 취소
              </button>
            )}
          </div>
        </form>
        <div className="ledger-overview">
          <h2>지출 요약</h2>
          {!summaries.length && (
            <p className="ledger-empty">
              첫 지출을 기록하면 카테고리별 합계와 정산이 여기에 나타납니다.
            </p>
          )}
          {summaries.map((s) => (
            <section className="ledger-currency" key={s.currency}>
              <small>{s.currency} · 실제 지출</small>
              <strong className="ledger-total">
                {money(s.total, s.currency)}
              </strong>
              <dl>
                {s.categories.map((c) => (
                  <div key={c.name}>
                    <dt>{c.name}</dt>
                    <dd>{money(c.amount, s.currency)}</dd>
                  </div>
                ))}
              </dl>
              {ledger.members.length > 1 && (
                <>
                  <h3>참여자별 정산</h3>
                  <div className="ledger-table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>이름</th>
                          <th>낸 돈</th>
                          <th>부담액</th>
                          <th>차액</th>
                        </tr>
                      </thead>
                      <tbody>
                        {s.balances.map((m) => (
                          <tr key={m.id}>
                            <th>{m.name}</th>
                            <td>{money(m.paid, s.currency)}</td>
                            <td>{money(m.share, s.currency)}</td>
                            <td>
                              {m.balance > 0
                                ? "받을 돈 "
                                : m.balance < 0
                                  ? "보낼 돈 "
                                  : "정산 완료 "}
                              {money(Math.abs(m.balance), s.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <h3>이렇게 보내면 정산됩니다</h3>
                  {s.transfers.length ? (
                    <ul className="ledger-transfers">
                      {s.transfers.map((t, i) => (
                        <li key={i}>
                          {name(t.from)} → {name(t.to)}{" "}
                          <strong>{money(t.amount, s.currency)}</strong>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>서로 주고받을 금액이 없습니다.</p>
                  )}
                  <p className="quiet-note">
                    현재 기록 기준 송금 제안입니다. 실제 송금 여부를 확인하는
                    기능은 아닙니다.
                  </p>
                </>
              )}
            </section>
          ))}
          <p className="quiet-note">
            통화별로 따로 계산합니다. 나누어떨어지지 않는 최소 단위(원·엔 또는
            0.01)는 참여자 등록 순서대로 배분합니다.
          </p>
        </div>
      </div>
      <section className="ledger-history">
        <h2>지출 내역 · {ledger.expenses.length.toLocaleString("ko-KR")}건</h2>
        {deleted && (
          <button
            className="secondary"
            onClick={() => {
              if (
                commit({ ...ledger, expenses: [...ledger.expenses, deleted] })
              )
                setDeleted(null);
            }}
          >
            방금 삭제한 지출 되돌리기
          </button>
        )}
        {!ledger.expenses.length && (
          <p className="quiet-note">아직 기록한 지출이 없습니다.</p>
        )}
        {[...ledger.expenses]
          .sort((a, b) => b.date.localeCompare(a.date))
          .map((e) => (
            <article key={e.id} className="ledger-expense">
              <div>
                <small>
                  {e.date} · {e.category}
                </small>
                <h3>{e.title}</h3>
                <p>
                  {name(e.payerId)} 결제 · 참여:{" "}
                  {e.participantIds.map(name).join(", ")}
                </p>
              </div>
              <strong>{money(e.amount, e.currency)}</strong>
              <div className="ledger-actions">
                <button
                  className="secondary"
                  aria-label={`${e.title} 수정`}
                  onClick={() => {
                    setForm({ ...e, amount: String(e.amount) });
                    setError("");
                    document
                      .querySelector(".ledger-entry")
                      ?.scrollIntoView({ block: "start" });
                  }}
                >
                  수정
                </button>
                <button
                  className="text-button"
                  aria-label={`${e.title} 삭제`}
                  onClick={() => {
                    if (
                      commit({
                        ...ledger,
                        expenses: ledger.expenses.filter((x) => x.id !== e.id),
                      })
                    ) {
                      setDeleted(e);
                      if (form.id === e.id) setForm(empty());
                    }
                  }}
                >
                  삭제
                </button>
              </div>
            </article>
          ))}
      </section>
    </section>
  );
}
