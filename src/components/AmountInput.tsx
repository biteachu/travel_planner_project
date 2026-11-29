"use client";
import { useState, type InputHTMLAttributes } from "react";
export function groupedNumber(value: string | number) {
  const [integer, decimals] = String(value).replaceAll(",", "").split(".");
  return (
    integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",") +
    (decimals === undefined ? "" : `.${decimals}`)
  );
}
export function AmountInput({
  value,
  onChange,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "type"> & {
  value: string | number;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));
  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      value={editing ? draft : groupedNumber(value)}
      onFocus={() => {
        // Keep the displayed value unchanged on focus so selecting/replacing
        // an existing amount does not lose the browser's text selection.
        setDraft(groupedNumber(value));
        setEditing(true);
      }}
      onBlur={() => setEditing(false)}
      onChange={(event) => {
        const raw = event.target.value.replaceAll(",", "");
        if (!/^\d*(\.\d*)?$/.test(raw)) return;
        setDraft(raw);
        event.target.value = raw;
        onChange?.(event);
      }}
    />
  );
}
