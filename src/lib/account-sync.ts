import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./supabase";
import { tripSchema, type Trip } from "./trip";

export class AccountConflict extends Error {
  constructor() {
    super(
      "계정에 다른 수정본이 있거나 삭제된 여행이어서 덮어쓰지 않았습니다. 현재 수정본을 사본으로 저장하거나 계정 여행을 불러와 비교해 주세요.",
    );
  }
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
      .join(",")}}`;
  return JSON.stringify(value);
}
async function digest(value: unknown) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonical(value)),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export function tripFingerprint(trip: Trip) {
  const { accountSync: _, ...content } = tripSchema.parse(trip);
  return digest(content);
}

/** No upsert: creation cannot replace an existing row; updates use a server-side CAS. */
export async function saveAccountTrip(
  client: SupabaseClient<Database>,
  owner: string,
  input: Trip,
) {
  const { accountSync, ...trip } = tripSchema.parse(input);
  const baseline =
    accountSync?.ownerId === owner ? accountSync.fingerprint : undefined;
  const fingerprint = await tripFingerprint(trip);
  const { data: remote, error: readError } = await client
    .from("trips")
    .select("data,updated_at")
    .eq("owner_id", owner)
    .eq("id", trip.id)
    .maybeSingle();
  if (readError) throw readError;
  if (remote) {
    const current = await tripFingerprint(tripSchema.parse(remote.data));
    if (current === fingerprint) return fingerprint; // Includes retry after a lost success response.
    if (!baseline || current !== baseline) throw new AccountConflict();
  } else if (baseline) throw new AccountConflict(); // Do not silently resurrect a deleted trip.
  const row = {
    id: trip.id,
    owner_id: owner,
    title: trip.title,
    // Account-only token is stripped by tripSchema before rendering, AI or export.
    data: { ...trip, _accountRevision: crypto.randomUUID() },
    updated_at: new Date().toISOString(),
  };
  if (!remote) {
    const { error } = await client.from("trips").insert(row);
    if (error?.code === "23505") throw new AccountConflict();
    if (error) throw error;
  } else {
    const token = (remote.data as Record<string, unknown>)._accountRevision;
    let update = client
      .from("trips")
      .update(row)
      .eq("owner_id", owner)
      .eq("id", trip.id)
      .eq("updated_at", remote.updated_at);
    update =
      typeof token === "string"
        ? update.eq("data->>_accountRevision", token)
        : update.is("data->>_accountRevision", null);
    const { data, error } = await update.select("id");
    if (error) throw error;
    if (data?.length !== 1) throw new AccountConflict();
  }
  return fingerprint;
}

/** Preserve divergent local books; import the account snapshot under a separate ID. */
export async function mergeAccountTrips(
  local: Trip[],
  incoming: Trip[],
  owner: string,
  active: Trip | null = null,
) {
  const books = [...local];
  let conflicts = 0;
  for (const remote of incoming) {
    const hash = await tripFingerprint(remote);
    const index = books.findIndex((t) => t.id === remote.id);
    const existing = index < 0 ? undefined : books[index];
    const localHash = existing && (await tripFingerprint(existing));
    const activeDiffers =
      active?.id === remote.id && (await tripFingerprint(active)) !== hash;
    if (
      !activeDiffers &&
      (!existing ||
        localHash === hash ||
        (existing.accountSync?.ownerId === owner &&
          localHash === existing.accountSync.fingerprint))
    ) {
      const synced = {
        ...remote,
        accountSync: { ownerId: owner, fingerprint: hash },
      };
      if (index < 0) books.push(synced);
      else books[index] = synced;
      continue;
    }
    conflicts++;
    const copy: Trip = {
      ...remote,
      accountSync: undefined,
      id: `account-copy-${await digest([owner, remote.id, hash])}`,
      title: `${remote.title.slice(0, 285)} (계정 사본)`,
    };
    // An edited prior account copy is also protected; unchanged imports are deduplicated.
    const priorCopy = books.find((t) => t.id === copy.id);
    if (
      priorCopy &&
      (await tripFingerprint(priorCopy)) === (await tripFingerprint(copy))
    )
      continue;
    if (priorCopy) copy.id = crypto.randomUUID();
    books.push(copy);
  }
  return { books, conflicts };
}
