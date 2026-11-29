"use client";
import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Compass,
  ArrowRight,
  ArrowLeft,
  Download,
  Plus,
  KeyRound,
  Check,
  X,
  Menu,
  LoaderCircle,
  MapPin,
  CalendarDays,
  Wallet,
  Users,
  LockKeyhole,
  Unlock,
  Trash2,
  Save,
  FolderOpen,
  Printer,
  Upload,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { GuidebookView } from "../components/GuidebookView";
import { PlacePhotoEnrichment } from "../components/PlacePhotoEnrichment";
import { enrichGuidebook } from "../lib/guide-enrichment";
import { GuideVisualEditor } from "../components/GuideVisualEditor";
import { LiveDayMap } from "../components/LiveDayMap";
import { TravelLedger } from "../components/TravelLedger";
import { AmountInput } from "../components/AmountInput";
import { examples } from "../lib/examples";
import { tokyoExample } from "../lib/public-example";
import {
  AccountConflict,
  saveAccountTrip,
  mergeAccountTrips,
} from "../lib/account-sync";
import {
  briefSchema,
  tripSchema,
  outlineSchema,
  type Brief,
  type Trip,
  type Outline,
  datesBetween,
  validateTrip,
  money,
  costSummary,
} from "../lib/trip";
import { downloadFile } from "../lib/download";
import { assertNoBookingReferences } from "../lib/booking-privacy";
import dynamic from "next/dynamic";
const ExportDialog = dynamic(
  () =>
    import("../components/ExportDialog").then((module) => module.ExportDialog),
  { ssr: false },
);
import { ReservationsEditor } from "../components/ReservationsEditor";
import { CostEditor } from "../components/CostEditor";
import { DemoWalkthrough } from "../components/DemoWalkthrough";
import {
  ChatGPTConnection,
  type ChatGPTStatus,
} from "../components/ChatGPTConnection";
import { guidebookCss } from "../lib/guidebook-style";
import { draftKey, readDraft, encodeDraft } from "../lib/draft";
import { moveActivity } from "../lib/editing";
import {
  checkpointSchema,
  createCheckpoint,
  advancePipeline,
  pipelineLabel,
  generationWorkload,
  type Checkpoint,
} from "../lib/pipeline";

import { briefErrors, briefStep, briefWarnings } from "../lib/brief-validation";

type View = "home" | "create" | "outline" | "work" | "library";
const blank: Brief = {
  country: "",
  cities: "",
  startDate: "",
  endDate: "",
  people: 1,
  rooms: 1,
  budget: 1500000,
  currency: "KRW",
  pace: "균형 있게",
  interests: [],
  preferences: "",
  avoid: "",
  arrival: "",
  departure: "",
  reservations: "",
};
const themes = [
  "로컬 음식",
  "문화·역사",
  "자연·풍경",
  "동네 산책",
  "예술·전시",
  "쇼핑",
  "카페",
  "휴식",
];
export default function Home() {
  const [view, setView] = useState<View>("home");
  const [brief, setBrief] = useState<Brief>(blank);
  const [trip, setTripState] = useState<Trip | null>(null);
  const tripRef = useRef<Trip | null>(null);
  const revisionContext = useRef(0);
  const [outline, setOutline] = useState<Outline | null>(null);
  const [library, setLibraryState] = useState<Trip[]>([]);
  const libraryRef = useRef<Trip[]>([]);
  const accountPending = useRef(false);
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountConflictId, setAccountConflictId] = useState<string | null>(
    null,
  );
  const [recoveryBackup, setRecoveryBackup] = useState<string | null>(null);
  const recoveryBlocked = useRef(false);
  const [inputErrors, setInputErrors] = useState<Record<string, string>>({});
  const [today, setToday] = useState("");
  const warnings = briefWarnings(brief, today);
  const [signedIn, setSignedIn] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [step, setStep] = useState(0);
  const [tab, setTab] = useState<"guide" | "edit" | "ledger">("guide");
  const [day, setDay] = useState(0);
  const [key, setKey] = useState("");
  const [keyOpen, setKeyOpen] = useState(false);
  const [chatGPT, setChatGPT] = useState<ChatGPTStatus>({
    available: false,
    connected: false,
  });
  const [keyVerified, setKeyVerified] = useState(false);
  const [keyError, setKeyError] = useState("");
  const [exportOpen, setExportOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [request, setRequest] = useState("");
  const [candidate, setCandidate] = useState<Trip | null>(null);
  const [events, setEvents] = useState<string[]>([]);
  const [email, setEmail] = useState("");
  const [checkpoint, setCheckpoint] = useState<Checkpoint | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  const [draftStatus, setDraftStatus] = useState("");
  const stopped = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const now = new Date();
    setToday(
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`,
    );
    let active = true;
    let unsubscribe: (() => void) | undefined;
    void import("../lib/supabase")
      .then(async ({ getSupabase }) => {
        const client = getSupabase();
        if (!client) {
          if (active) setAuthReady(true);
          return;
        }
        const { data } = client.auth.onAuthStateChange((_event, session) => {
          if (active) {
            setSignedIn(!!session?.user);
            setAuthReady(true);
          }
        });
        unsubscribe = () => data.subscription.unsubscribe();
        if (!active) {
          unsubscribe();
          return;
        }
        const { data: sessionData } = await client.auth.getSession();
        if (active) {
          setSignedIn(!!sessionData.session?.user);
          setAuthReady(true);
        }
      })
      .catch(() => {
        if (active) setAuthReady(true);
      });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);
  function validateInputs(through: number) {
    const errors = Object.fromEntries(
      Object.entries(briefErrors(brief)).filter(
        ([name]) => briefStep(name) <= through,
      ),
    );
    setInputErrors(errors);
    const first = Object.keys(errors).sort(
      (a, b) => briefStep(a) - briefStep(b),
    )[0];
    if (!first) return true;
    setStep(briefStep(first));
    requestAnimationFrame(() => {
      const target = document.getElementById(`brief-${first}`);
      const details = target?.closest("details");
      if (details) details.open = true;
      target?.focus();
    });
    return false;
  }
  function goToStep(next: number) {
    if (next <= step || validateInputs(next - 1)) {
      setStep(next);
      setError("");
    }
  }
  const fieldError = (name: string) =>
    inputErrors[name] ? (
      <small className="field-error" id={`error-${name}`} role="alert">
        {inputErrors[name]}
      </small>
    ) : null;
  const fieldLabels: Record<string, string> = {
    country: "어느 나라로 떠나시나요?",
    cities: "가고 싶은 도시",
    startDate: "여행 시작일",
    endDate: "여행 종료일",
    people: "함께 가는 인원",
    rooms: "숙박 객실 수",
    budget: "일행 전체 예산",
    preferences: "나만의 취향",
    avoid: "피하고 싶은 것",
    arrival: "현지 도착 시간",
    departure: "현지 출발 시간",
    reservations: "추가 예약 메모·꼭 지킬 조건",
    firstDayStart: "첫날 활동 시작 가능 시간",
    lastDayEnd: "마지막 날 활동 종료 시간",
  };
  const fieldA11y = (name: string) => ({
    "aria-label": fieldLabels[name],
    id: `brief-${name}`,
    "aria-invalid": !!inputErrors[name],
    "aria-describedby":
      [
        inputErrors[name] ? `error-${name}` : "",
        warnings[name] ? `warning-${name}` : "",
      ]
        .filter(Boolean)
        .join(" ") || undefined,
  });
  useEffect(() => {
    fetch("/api/chatgpt/status")
      .then((r) => r.json())
      .then((data) => {
        if (!data.error) setChatGPT(data);
        const result = new URLSearchParams(window.location.search).get(
          "chatgpt",
        );
        if (result) {
          setKeyOpen(true);
          if (result === "failed")
            setKeyError(
              "ChatGPT 로그인을 완료하지 못했습니다. 다시 연결해 주세요.",
            );
          window.history.replaceState(null, "", window.location.pathname);
        }
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    try {
      const draft = readDraft(localStorage.getItem(draftKey));
      if (draft) {
        setBrief(draft.brief);
        setStep(draft.step);
        setDraftStatus("이 브라우저의 입력 초안을 불러왔습니다.");
      }
    } catch {
      setDraftStatus(
        "브라우저 저장소를 사용할 수 없습니다. 입력은 현재 화면에만 유지됩니다.",
      );
    }
    try {
      const pending = checkpointSchema.safeParse(
        JSON.parse(localStorage.getItem("travel-pending-v1") || "null"),
      );
      if (pending.success) {
        setCheckpoint(pending.data);
        setOutline(pending.data.outline);
        if (pending.data.phase === "complete" && pending.data.trip) {
          setTrip(pending.data.trip);
          setView("work");
          setNotice(
            "보관을 마치지 못한 가이드북을 복구했습니다. 내용을 확인하고 보관하거나 파일로 내려받아 주세요.",
          );
        }
      }
    } catch {
      setNotice(
        "생성 진행 기록을 읽지 못했습니다. 보관된 여행은 별도로 확인합니다.",
      );
    }
    try {
      const rawBooks = localStorage.getItem("travel-books-v1") ?? "[]";
      let data: unknown;
      try {
        data = JSON.parse(rawBooks);
      } catch {
        // Keep the exact text for recovery, including truncated or empty JSON.
      }
      setRecoveryBackup(localStorage.getItem("travel-books-recovery-v1"));
      if (
        !Array.isArray(data) ||
        data.some((item) => !tripSchema.safeParse(item).success)
      ) {
        setRecoveryBackup(rawBooks);
        try {
          localStorage.setItem("travel-books-recovery-v1", rawBooks);
          setNotice(
            "읽을 수 없는 여행이 있어 원본을 별도 보존했습니다. 내 여행책에서 복구용 JSON을 내려받을 수 있습니다.",
          );
        } catch {
          recoveryBlocked.current = true;
          setNotice(
            "복구본을 추가 저장할 공간이 부족합니다. 내 여행책에서 복구용 JSON을 먼저 내려받으세요. 기존 보관본 덮어쓰기는 차단했습니다.",
          );
        }
      }
      setLibrary(
        Array.isArray(data)
          ? data
              .map((x) => tripSchema.safeParse(x))
              .filter((x) => x.success)
              .map((x) => x.data as Trip)
          : [],
      );
    } catch {
      recoveryBlocked.current = true;
      setNotice(
        "보관함을 읽지 못해 기존 원본 보호를 위해 저장·삭제를 중단했습니다. 브라우저 저장소 설정을 확인한 뒤 새로고침해 주세요.",
      );
    }
    setDraftReady(true);
  }, []);
  useEffect(() => {
    if (!draftReady || (view !== "create" && view !== "outline")) return;
    try {
      localStorage.setItem(draftKey, encodeDraft({ brief, step }));
      const hasInput = Object.entries(brief).some(
        ([name, value]) =>
          JSON.stringify(value ?? "") !==
          JSON.stringify(blank[name as keyof Brief] ?? ""),
      );
      setDraftStatus(
        hasInput
          ? "입력 내용을 이 브라우저에 자동 보관했습니다."
          : "입력하면 이 브라우저에 자동으로 보관됩니다.",
      );
    } catch {
      setDraftStatus(
        "입력 초안을 보관하지 못했습니다. 새로고침 전에 내용을 복사해 주세요.",
      );
    }
  }, [brief, step, view, draftReady]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(t);
  }, [notice]);
  function startNewTrip() {
    setInputErrors({});
    setBrief({ ...blank, interests: [] });
    setStep(0);
    setOutline(null);
    setRequest("");
    setDraftStatus("");
    try {
      localStorage.removeItem(draftKey);
    } catch {
      setDraftStatus(
        "이전 입력 초안을 지우지 못했습니다. 저장소 설정을 확인해 주세요.",
      );
    }
    navigate("create");
  }
  function navigate(v: View) {
    revisionContext.current++;
    setCandidate(null);
    setView(v);
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function save(t = trip) {
    if (!t) return false;
    if (recoveryBlocked.current) {
      setError(
        "기존 원본 보호를 위해 보관을 중단했습니다. 내 여행책에서 복구용 JSON을 내려받고 브라우저 저장 공간을 확보해 주세요.",
      );
      return false;
    }
    const validated = tripSchema.safeParse(t);
    if (!validated.success) {
      setError(
        "저장하지 못했습니다. 비어 있는 제목·시간과 활동 수·비용 입력을 확인해 주세요. 이전 보관본은 유지됩니다.",
      );
      return false;
    }
    const next = [
      validated.data,
      ...libraryRef.current.filter((x) => x.id !== t.id),
    ];
    try {
      localStorage.setItem("travel-books-v1", JSON.stringify(next));
      setLibrary(next);
      if (checkpoint?.phase === "complete" && checkpoint.trip?.id === t.id) {
        localStorage.removeItem("travel-pending-v1");
        setCheckpoint(null);
      }
      setNotice("이 브라우저에 여행을 보관했습니다.");
      return true;
    } catch {
      setError("브라우저 저장 공간이 부족합니다. JSON 파일로 내보내 주세요.");
      return false;
    }
  }
  function setLibrary(next: Trip[]) {
    libraryRef.current = next;
    setLibraryState(next);
  }
  function setTrip(next: Trip | null) {
    if (
      next &&
      next.id === tripRef.current?.id &&
      !next.ledger &&
      tripRef.current.ledger
    )
      next = { ...next, ledger: tripRef.current.ledger };
    if (
      next &&
      next.id === tripRef.current?.id &&
      !next.visuals &&
      tripRef.current.visuals
    ) {
      next = { ...next, visuals: tripRef.current.visuals };
    }
    tripRef.current = next;
    revisionContext.current++;
    setCandidate(null);
    setTripState(next);
  }
  function openExample(i: number) {
    setTrip(structuredClone(examples[i]));
    setDay(0);
    setTab("guide");
    navigate("work");
  }
  function updateTrip(next: Trip) {
    setCandidate(null);
    setTrip({
      ...next,
      accountSync:
        tripRef.current?.id === next.id
          ? tripRef.current.accountSync
          : undefined,
      version: next.version + 1,
      updatedAt: new Date().toISOString(),
      status: "확인 필요",
    });
    setCandidate(null);
  }
  async function callAgent(
    stage: string,
    payload: unknown,
    forceClaude = false,
  ) {
    // Actual spending and companion names are not needed to plan an itinerary.
    if (payload && typeof payload === "object" && "trip" in payload) {
      const supplied = (payload as { trip?: Trip }).trip;
      if (supplied) {
        const {
          ledger: _ledger,
          accountSync: _accountSync,
          ...planningTrip
        } = supplied;
        payload = { ...payload, trip: planningTrip };
      }
    }
    assertNoBookingReferences(payload);
    const useChatGPT = chatGPT.connected && !forceClaude;
    if (useChatGPT && !chatGPT.model) {
      setKeyOpen(true);
      throw new Error("ChatGPT 구독으로 사용할 모델을 먼저 선택해 주세요.");
    }
    if (!useChatGPT && !key.trim()) {
      setKeyOpen(true);
      throw new Error("본인의 Anthropic API 키를 먼저 입력해 주세요.");
    }
    const ctrl = new AbortController();
    controller.current = ctrl;
    try {
      const response = await fetch(
        useChatGPT ? "/api/chatgpt/agent" : "/api/agent",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            useChatGPT
              ? { stage, payload }
              : { key: key.trim(), stage, payload },
          ),
          signal: ctrl.signal,
        },
      );
      const data = await response.json();
      // A completed response must not be applied after the user cancels it.
      ctrl.signal.throwIfAborted();
      if (!response.ok)
        throw new Error(data.error || "요청을 처리하지 못했습니다.");
      return data;
    } catch (error) {
      if (ctrl.signal.aborted)
        throw new Error("요청을 중단했습니다. 완료된 결과는 유지됩니다.");
      throw error;
    } finally {
      if (controller.current === ctrl) controller.current = null;
    }
  }
  async function generateOutline() {
    if (!validateInputs(2)) return;
    const result = briefSchema.safeParse(brief);
    if (!result.success) return;
    setError("");
    setBusy("여행 조건을 읽고 거점을 제안하고 있습니다");
    setEvents(["총괄: 취향·기간·예산 확인"]);
    try {
      const data = await callAgent("outline", { brief: result.data });
      setOutline(outlineSchema.parse(data.result));
      navigate("outline");
    } catch (e) {
      setError(e instanceof Error ? e.message : "요청 실패");
    } finally {
      setBusy("");
    }
  }
  async function generate(resume = false) {
    if (!outline) return;
    setError("");
    setEvents([]);
    stopped.current = false;
    try {
      let state =
        resume && checkpoint ? checkpoint : createCheckpoint(brief, outline);
      setCheckpoint(state);
      setBusy(pipelineLabel(state));
      localStorage.setItem("travel-pending-v1", JSON.stringify(state));
      while (state.phase !== "complete") {
        if (stopped.current)
          throw new Error("중단했습니다. 완료한 단계부터 이어갈 수 있습니다.");
        setBusy(pipelineLabel(state));
        state = await advancePipeline(state, callAgent);
        if (stopped.current)
          throw new Error("중단했습니다. 완료한 단계부터 이어갈 수 있습니다.");
        setCheckpoint(state);
        localStorage.setItem("travel-pending-v1", JSON.stringify(state));
        if (state.trip) setTrip(state.trip);
        setEvents([
          `완료된 날짜: ${state.days.length}일`,
          state.research
            ? `자료 조사: ${state.research.method}`
            : "자료 조사 대기",
        ]);
      }
      const t = tripSchema.parse(state.trip);
      setTrip(t);
      const saved = save(t);
      if (saved) {
        localStorage.removeItem("travel-pending-v1");
        setCheckpoint(null);
      }
      setDay(0);
      setTab("guide");
      navigate("work");
      setNotice(
        saved
          ? "가이드북을 만들었습니다. 확인 필요 항목을 먼저 살펴보세요."
          : "가이드북은 완성됐지만 보관하지 못했습니다. 복구용 진행 데이터는 유지했습니다. 파일로 내려받거나 저장 공간을 확보한 뒤 보관해 주세요.",
      );
    } catch (e) {
      setError(
        stopped.current
          ? "중단했습니다. 완료한 단계부터 이어갈 수 있습니다."
          : e instanceof Error
            ? e.message
            : "생성 실패. 완료된 단계는 유지됩니다.",
      );
    } finally {
      setBusy("");
    }
  }
  async function enrichBook() {
    const original = tripRef.current;
    if (!original || busy) return;
    stopped.current = false;
    setError("");
    setBusy("관광지 해설과 맛집·술집 자료를 보강하고 있습니다");
    try {
      const next = await enrichGuidebook(
        original,
        async (stage, payload) => {
          setBusy(
            stage === "research"
              ? "장소와 음식점의 공개 자료를 조사하고 있습니다"
              : "관광지 해설과 메뉴·추천 특징을 정리하고 있습니다",
          );
          return callAgent(stage, payload);
        },
        () => {
          if (stopped.current)
            throw new Error("보강을 중단했습니다. 기존 여행책은 유지됩니다.");
          const current = tripRef.current;
          if (
            !current ||
            current.id !== original.id ||
            JSON.stringify(current.days) !== JSON.stringify(original.days)
          )
            throw new Error(
              "여행 일정이 바뀌어 보강 결과를 적용하지 않았습니다.",
            );
        },
      );
      const updated = {
        ...next,
        visuals: tripRef.current?.visuals || next.visuals,
      };
      setTrip(updated);
      const saved = save(updated);
      setNotice(
        `기존 일정은 유지하고 장소 해설 ${updated.placeGuides?.length || 0}개, 음식점 후보 ${updated.recommendations?.filter((r) => r.kind === "식당").length || 0}개를 정리했습니다.${saved ? " 여행책에 보관했습니다." : " 저장하지 못했으므로 JSON으로 내려받아 주세요."}`,
      );
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "보강하지 못했습니다. 기존 여행책은 유지됩니다.",
      );
    } finally {
      setBusy("");
    }
  }
  async function revise() {
    if (!trip || !request.trim()) return;
    const original = trip;
    const context = revisionContext.current;
    setError("");
    setBusy("선택한 하루를 다시 계획하고 있습니다");
    try {
      const result = await callAgent("revise", {
        trip,
        date: trip.days[day].date,
        instruction: request,
      });
      if (tripRef.current !== original || revisionContext.current !== context) {
        setNotice(
          "여행이나 선택 화면이 바뀌어 이전 조건의 수정안을 적용하지 않았습니다. 현재 내용으로 다시 요청해 주세요.",
        );
        return;
      }
      const t = tripSchema.parse(result.result);
      const issues = validateTrip(t, trip);
      if (issues.some((s) => s.includes("고정")))
        throw new Error("고정 일정이 변경되어 결과를 적용하지 않았습니다.");
      setCandidate(t);
    } catch (e) {
      setError(e instanceof Error ? e.message : "수정 실패");
    } finally {
      setBusy("");
    }
  }
  async function account(
    action: "login" | "save" | "saveCopy" | "load" | "logout" | "delete",
    target?: Trip,
  ) {
    if (accountPending.current) return;
    accountPending.current = true;
    setAccountBusy(true);
    const initialLibrary = libraryRef.current;
    const initialTrip = tripRef.current;
    const initialContext = revisionContext.current;
    try {
      const initialStoredBooks = localStorage.getItem("travel-books-v1");
      if (recoveryBlocked.current && (action === "load" || action === "delete"))
        throw new Error(
          "원본 보호를 위해 보관 목록 변경을 중단했습니다. 복구용 JSON을 내려받고 저장 공간을 확보해 주세요.",
        );
      const { getSupabase } = await import("../lib/supabase");
      const client = getSupabase();
      if (!client)
        throw new Error(
          "계정 저장 서비스가 아직 연결되지 않았습니다. 브라우저 보관과 HTML 다운로드를 이용해 주세요.",
        );
      if (action === "logout") {
        const { error } = await client.auth.signOut();
        if (error) throw error;
        setNotice(
          "로그아웃했습니다. 이 브라우저의 여행 파일은 별도로 보관됩니다.",
        );
        return;
      }
      if (action === "login") {
        if (!email.includes("@"))
          throw new Error("이메일 주소를 입력해 주세요.");
        const { error } = await client.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        setNotice("로그인 링크를 이메일로 보냈습니다.");
      } else {
        const {
          data: { user },
        } = await client.auth.getUser();
        if (!user) throw new Error("이메일 링크로 먼저 로그인해 주세요.");
        if ((action === "save" || action === "saveCopy") && initialTrip) {
          const validated = tripSchema.parse(
            action === "saveCopy"
              ? {
                  ...initialTrip,
                  id: crypto.randomUUID(),
                  accountSync: undefined,
                  title: `${initialTrip.title.slice(0, 285)} (사본)`,
                }
              : initialTrip,
          );
          const fingerprint = await saveAccountTrip(client, user.id, validated);
          const synced = {
            ...validated,
            accountSync: { ownerId: user.id, fingerprint },
          };
          setAccountConflictId(null);
          setError("");
          const unchanged = tripRef.current === initialTrip;
          const stored =
            libraryRef.current === initialLibrary &&
            localStorage.getItem("travel-books-v1") === initialStoredBooks &&
            !recoveryBlocked.current &&
            save(synced);
          if (unchanged) setTrip(synced);
          if (action === "saveCopy") {
            setNotice(
              stored
                ? "기존 여행을 유지하고 현재 수정본을 별도 사본으로 계정과 브라우저에 저장했습니다."
                : "사본을 계정에 저장했습니다. 현재 화면과 브라우저 수정본은 유지했습니다. 내 여행책에서 계정 여행을 불러올 수 있습니다.",
            );
            return;
          }
          setNotice(
            unchanged
              ? `계정에 여행을 저장했습니다. 변경된 저장본은 버전 기록으로 보존됩니다.${stored ? "" : " 브라우저 보관본은 변경하지 못했습니다. 현재 화면에서 보관하거나 백업을 내려받아 주세요."}`
              : "저장을 요청한 시점의 여행을 계정에 저장했습니다. 그 뒤의 편집 내용은 다시 저장해 주세요.",
          );
        }
        if (action === "delete" && target) {
          const { error } = await client
            .from("trips")
            .delete()
            .eq("owner_id", user.id)
            .eq("id", target.id);
          if (error) throw error;
          if (recoveryBlocked.current)
            throw new Error(
              "계정 삭제는 완료했습니다. 복구 원본 보호를 위해 브라우저 보관본은 유지했습니다.",
            );
          const changedLocally = libraryRef.current.some(
            (item) => item.id === target.id && item !== target,
          );
          const next = libraryRef.current.filter(
            (item) => item.id !== target.id || changedLocally,
          );
          try {
            localStorage.setItem("travel-books-v1", JSON.stringify(next));
          } catch {
            throw new Error(
              "계정 삭제는 완료했지만 브라우저 보관본을 지우지 못했습니다. 브라우저 저장소 설정을 확인해 주세요.",
            );
          }
          setLibrary(next);
          if (
            tripRef.current?.id === target.id &&
            revisionContext.current === initialContext
          )
            setTrip(null);
          setNotice(
            changedLocally
              ? "계정의 여행·버전 기록을 삭제했습니다. 요청 후 새로 보관한 브라우저 수정본은 유지했습니다."
              : "계정의 여행·버전 기록과 이 브라우저의 보관본을 삭제했습니다. 다른 기기에 따로 보관한 파일은 남아 있을 수 있습니다.",
          );
        }
        if (action === "load") {
          const { data, error } = await client
            .from("trips")
            .select("data")
            .order("updated_at", { ascending: false });
          if (error) throw error;
          const loaded = (data || []).map((r) => tripSchema.parse(r.data));
          const merged = await mergeAccountTrips(
            initialLibrary,
            loaded,
            user.id,
            initialTrip,
          );
          if (
            recoveryBlocked.current ||
            libraryRef.current !== initialLibrary ||
            tripRef.current !== initialTrip ||
            localStorage.getItem("travel-books-v1") !== initialStoredBooks
          )
            throw new Error(
              "불러오는 동안 브라우저 보관 목록이 변경되어 현재 내용을 유지했습니다. 계정 여행 불러오기를 다시 눌러 주세요.",
            );
          const next = merged.books;
          localStorage.setItem("travel-books-v1", JSON.stringify(next));
          setLibrary(next);
          setNotice(
            merged.conflicts
              ? `다른 내용의 여행 ${merged.conflicts}개는 로컬 수정본을 유지하고 계정본을 ‘계정 사본’으로 보관했습니다.`
              : "계정에서 여행을 불러왔습니다.",
          );
        }
      }
    } catch (e) {
      if (e instanceof AccountConflict && initialTrip)
        setAccountConflictId(initialTrip.id);
      setError(e instanceof Error ? e.message : "계정 요청 실패");
    } finally {
      accountPending.current = false;
      setAccountBusy(false);
    }
  }
  const field = (name: keyof Brief, value: unknown) => {
    setBrief((b) => ({ ...b, [name]: value }));
    setInputErrors((current) => {
      const next = { ...current };
      delete next[name];
      return next;
    });
  };
  const formGroups = [
    <div className="form-grid" key="destination">
      <label>
        어느 나라로 떠나시나요?
        <input
          required
          placeholder="예: 일본, 튀르키예"
          {...fieldA11y("country")}
          value={brief.country}
          onChange={(e) => field("country", e.target.value)}
        />
        {fieldError("country")}
      </label>
      <label>
        가고 싶은 도시
        <input
          placeholder="예: 도쿄, 교토"
          {...fieldA11y("cities")}
          value={brief.cities}
          onChange={(e) => field("cities", e.target.value)}
        />
        {fieldError("cities")}
        <small>미정이면 비워 두세요. AI가 추천해 드립니다.</small>
      </label>
      <label>
        여행 시작일
        <input
          type="date"
          {...fieldA11y("startDate")}
          value={brief.startDate}
          onChange={(e) => field("startDate", e.target.value)}
        />
        {fieldError("startDate")}
        {warnings.startDate && (
          <small id="warning-startDate" className="field-warning" role="status">
            {warnings.startDate}
          </small>
        )}
      </label>
      <label>
        여행 종료일
        <input
          type="date"
          min={brief.startDate}
          {...fieldA11y("endDate")}
          value={brief.endDate}
          onChange={(e) => field("endDate", e.target.value)}
        />
        {fieldError("endDate")}
      </label>
      <label>
        함께 가는 인원
        <input
          type="number"
          min="1"
          max="30"
          {...fieldA11y("people")}
          value={brief.people}
          onChange={(e) => field("people", Number(e.target.value))}
        />
        {fieldError("people")}
      </label>
      <label>
        숙박 객실 수
        <input
          type="number"
          min="1"
          max="20"
          {...fieldA11y("rooms")}
          value={brief.rooms}
          onChange={(e) => field("rooms", Number(e.target.value))}
        />
        {fieldError("rooms")}
      </label>
    </div>,
    <div key="taste">
      <label>어떤 여행을 좋아하세요?</label>
      <div className="theme-options">
        {themes.map((t) => (
          <button
            type="button"
            aria-pressed={brief.interests.includes(t)}
            className={brief.interests.includes(t) ? "selected" : ""}
            key={t}
            onClick={() =>
              field(
                "interests",
                brief.interests.includes(t)
                  ? brief.interests.filter((x) => x !== t)
                  : [...brief.interests, t],
              )
            }
          >
            {t}
          </button>
        ))}
      </div>
      <label>
        나만의 취향
        <textarea
          placeholder="작은 골목, 바다를 보는 카페, 지역 음식… 좋아했던 여행 경험을 알려주세요."
          {...fieldA11y("preferences")}
          value={brief.preferences}
          onChange={(e) => field("preferences", e.target.value)}
        />
        {fieldError("preferences")}
      </label>
      <label>
        피하고 싶은 것
        <textarea
          placeholder="많이 걷기, 붐비는 곳, 특정 음식 등"
          {...fieldA11y("avoid")}
          value={brief.avoid}
          onChange={(e) => field("avoid", e.target.value)}
        />
        {fieldError("avoid")}
      </label>
      <label>
        여행의 속도
        <select
          value={brief.pace}
          onChange={(e) => field("pace", e.target.value)}
        >
          {["여유롭게", "균형 있게", "알차게"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
    </div>,
    <div className="form-grid" key="budget">
      <label>
        일행 전체 예산
        <AmountInput
          min="1"
          {...fieldA11y("budget")}
          value={brief.budget}
          onChange={(e) => field("budget", Number(e.target.value))}
        />
        {fieldError("budget")}
        <small>항공료 제외 · 숙박과 현지 경비 포함</small>
      </label>
      <label>
        기준 통화
        <select
          value={brief.currency}
          onChange={(e) => field("currency", e.target.value)}
        >
          {["KRW", "USD", "EUR", "JPY", "TRY"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label className="full">
        추가 예약 메모·꼭 지킬 조건
        <textarea
          placeholder="날짜, 시간, 숙소·방문지 이름만 입력하세요. 예약번호·여권정보는 입력하지 마세요."
          {...fieldA11y("reservations")}
          value={brief.reservations}
          onChange={(e) => field("reservations", e.target.value)}
        />
        {fieldError("reservations")}
        <small>
          메모는 AI가 참고하는 설명입니다. 반드시 지켜야 하는 예약은 아래 확정
          일정에 날짜·시간을 등록해 주세요.
        </small>
      </label>
      <label>
        첫날 활동 시작 가능 시간
        <input
          type="time"
          {...fieldA11y("firstDayStart")}
          value={brief.firstDayStart || ""}
          onChange={(e) => field("firstDayStart", e.target.value)}
        />
        {fieldError("firstDayStart")}
        <small>현지 시간 · 입국 수속과 공항 이동을 마친 뒤 가능한 시간</small>
      </label>
      <label>
        마지막 날 활동 종료 시간
        <input
          type="time"
          {...fieldA11y("lastDayEnd")}
          value={brief.lastDayEnd || ""}
          onChange={(e) => field("lastDayEnd", e.target.value)}
        />
        {fieldError("lastDayEnd")}
        <small>
          현지 시간 · 공항 이동과 출국 수속에 필요한 시간을 미리 제외해 주세요.
        </small>
      </label>
      <p className="quiet-note full">
        위 시간은 관광·식사·이동·숙박 등 모든 일정 항목에 적용됩니다. 비워 두면
        활동 시간대를 제한하지 않습니다. 항공편의 실제 운항과 공항별 수속 시간은
        직접 확인해 주세요.
      </p>
      <details className="full travel-extra-notes">
        <summary>항공편 도착·출발 메모 (선택)</summary>
        <p>
          위 활동 시간과 별도로 AI에게 전달할 항공편·공항 이동 메모가 있을 때만
          입력하세요.
        </p>
        <label>
          현지 도착 시간
          <input
            placeholder="예: 오후 2시 공항 도착"
            {...fieldA11y("arrival")}
            value={brief.arrival}
            onChange={(e) => field("arrival", e.target.value)}
          />
          {fieldError("arrival")}
        </label>
        <label>
          현지 출발 시간
          <input
            placeholder="예: 오후 5시 출국"
            {...fieldA11y("departure")}
            value={brief.departure}
            onChange={(e) => field("departure", e.target.value)}
          />
          {fieldError("departure")}
        </label>
      </details>
      <div className="full" id="brief-fixedEvents" tabIndex={-1}>
        <ReservationsEditor
          brief={brief}
          onChange={(fixedEvents) => field("fixedEvents", fixedEvents)}
        />
        {fieldError("fixedEvents")}
      </div>
    </div>,
  ];
  return (
    <>
      <style>{guidebookCss}</style>
      <header className="site-header">
        <button className="brand" onClick={() => navigate("home")}>
          <Compass size={27} />
          <span>
            여행의 결<small>나만의 여행책을 만드는 곳</small>
          </span>
        </button>
        <nav>
          <button onClick={() => navigate("library")}>내 여행책</button>
          <button
            className={`key-button${keyVerified || chatGPT.connected ? " key-connected" : ""}`}
            onClick={() => setKeyOpen(true)}
          >
            {keyVerified || chatGPT.connected ? (
              <Check size={16} aria-hidden="true" />
            ) : (
              <KeyRound size={16} aria-hidden="true" />
            )}
            {chatGPT.connected
              ? "ChatGPT 구독 연결됨"
              : keyVerified
                ? "API 키 연결 완료"
                : key
                  ? "API 키 확인 필요"
                  : "API 키 설정"}
          </button>
        </nav>
      </header>
      <main>
        {notice && (
          <div className="toast" role="status">
            <Check size={17} />
            {notice}
          </div>
        )}
        {error && (
          <div className="error-banner" role="alert">
            {error}
            <button aria-label="오류 닫기" onClick={() => setError("")}>
              <X size={16} />
            </button>
          </div>
        )}
        {checkpoint && checkpoint.phase !== "complete" && !busy && (
          <div className="resume-banner">
            <div>
              <strong>만들던 여행책이 있어요</strong>
              <small>
                {checkpoint.outline.title} · {checkpoint.days.length}일 완료
              </small>
            </div>
            <button
              className="secondary"
              onClick={() => {
                setBrief(checkpoint.brief);
                setOutline(checkpoint.outline);
                navigate("outline");
              }}
            >
              진행 확인
            </button>
            <button className="primary small" onClick={() => generate(true)}>
              이어서 만들기
            </button>
            <button
              aria-label="진행 중인 초안 삭제"
              onClick={() => {
                if (!window.confirm("생성 중인 초안을 삭제할까요?")) return;
                localStorage.removeItem("travel-pending-v1");
                setCheckpoint(null);
              }}
            >
              <Trash2 size={16} />
            </button>
          </div>
        )}
        {view === "home" && (
          <>
            <section className="hero world-hero">
              <div className="hero-copy">
                <h1>
                  세계 어디로든,
                  <br />
                  나의 방식으로.
                </h1>
                <p className="hero-description">
                  가고 싶은 나라와 도시, 좋아하는 여행의 모습을 알려주세요.
                  <br />
                  여러 AI 에이전트가 취향과 동선을 함께 살펴,
                  <br />
                  나만을 위한 여행 가이드북으로 엮어 드립니다.
                </p>
                <div className="hero-actions">
                  <button
                    className="primary"
                    onClick={() => {
                      startNewTrip();
                    }}
                  >
                    내 여행책 만들기 <Plus size={18} />
                  </button>
                  <button
                    className="text-button"
                    onClick={() =>
                      document
                        .getElementById("examples")
                        ?.scrollIntoView({ behavior: "smooth" })
                    }
                  >
                    예시 먼저 둘러보기 <ArrowRight size={16} />
                  </button>
                  <button
                    className="text-button"
                    onClick={() => setDemoOpen(true)}
                  >
                    만드는 과정 살펴보기
                  </button>
                </div>
                <p className="quiet-note">
                  <KeyRound size={14} />
                  {chatGPT.connected
                    ? "ChatGPT 구독 사용 중 · 사용량은 ChatGPT 설정에서 관리해요."
                    : chatGPT.available
                      ? "개인 API 키 또는 이 PC의 ChatGPT 구독으로. 예시는 키 없이 열 수 있어요."
                      : "나의 Claude API 키로 여행을 만들어요. 예시는 키 없이 열 수 있어요."}
                </p>
              </div>
              <div className="world-visual">
                <div
                  className="world-mosaic"
                  aria-label="세계의 다양한 여행 풍경"
                >
                  <figure className="world-photo world-city">
                    <img
                      src="/travel-photos/tokyo.webp"
                      alt="일본 도쿄의 거리 너머로 보이는 도쿄 타워"
                      width={1000}
                      height={1500}
                      fetchPriority="high"
                    />
                    <figcaption>
                      <small>도시의 리듬 속으로</small>
                      <strong>도쿄, 일본</strong>
                    </figcaption>
                  </figure>
                  <figure className="world-photo world-mountain">
                    <img
                      src="/travel-photos/dolomites.webp"
                      alt="구름에 둘러싸인 이탈리아 돌로미티 산봉우리"
                      width={1000}
                      height={667}
                    />
                    <figcaption>
                      <small>조금 더 멀리, 자연으로</small>
                      <strong>돌로미티, 이탈리아</strong>
                    </figcaption>
                  </figure>
                  <figure className="world-photo world-coast">
                    <img
                      src="/travel-photos/namibia.webp"
                      alt="나미비아의 모래 언덕과 대서양 해안"
                      width={1000}
                      height={563}
                    />
                    <figcaption>
                      <small>처음 마주하는 풍경</small>
                      <strong>샌드위치 하버, 나미비아</strong>
                    </figcaption>
                  </figure>
                </div>
                <div className="world-caption">
                  <BookOpen size={20} aria-hidden="true" />
                  <span>
                    목적지는 자유롭게. 여행은 한 권으로.
                    <small>나만의 일정 · HTML 가이드북 · 오프라인 열람</small>
                  </span>
                </div>
                <details className="photo-credits">
                  <summary>사진 출처</summary>
                  <p>
                    Unsplash 사진:{" "}
                    <a
                      href="https://unsplash.com/photos/U23rKRn2PEY"
                      target="_blank"
                      rel="noreferrer"
                    >
                      도쿄 · Ryunosuke Kikuno
                    </a>
                    ,{" "}
                    <a
                      href="https://unsplash.com/photos/ZbNgY10MyO8"
                      target="_blank"
                      rel="noreferrer"
                    >
                      돌로미티 · Otis w
                    </a>
                    ,{" "}
                    <a
                      href="https://unsplash.com/photos/hJKRf9_KbhU"
                      target="_blank"
                      rel="noreferrer"
                    >
                      나미비아 · NIR HIMI
                    </a>
                    . 여행을 떠올리기 위한 사진이며 완성된 일정 예시는 아래에서
                    볼 수 있습니다.
                  </p>
                </details>
              </div>
            </section>
            <section className="how">
              <div>
                <span>01</span>
                <h3>취향을 들려주세요</h3>
                <p>
                  어디로, 누구와, 어떤 속도로.
                  <br />
                  좋아하는 여행의 모습을 알려주세요.
                </p>
              </div>
              <div>
                <span>02</span>
                <h3>함께 계획을 다듬어요</h3>
                <p>
                  도시와 동선을 먼저 정한 뒤,
                  <br />
                  에이전트가 장소와 이야기를 채웁니다.
                </p>
              </div>
              <div>
                <span>03</span>
                <h3>나만의 여행책을 가져가세요</h3>
                <p>
                  일정·맛집·이동·준비물까지.
                  <br />
                  여행 중에도 한 권으로 펼쳐보세요.
                </p>
              </div>
            </section>
            <section className="examples-section" id="examples">
              <div className="section-heading">
                <div>
                  <h2>완성된 여행책은 어떤 모습일까요?</h2>
                  <p className="example-scope">
                    실제 AI 생성 결과를 공개용으로 다듬은 여행책입니다.
                    <br />새 여행은 원하는 나라와 도시로 직접 만들 수 있어요.
                  </p>
                </div>
                <span>키 없이 열어보는 예시</span>
              </div>
              <button
                className="featured-example"
                onClick={() => {
                  setTrip(structuredClone(tokyoExample));
                  setDay(0);
                  setTab("guide");
                  navigate("work");
                }}
              >
                <img
                  src="/travel-photos/tokyo.webp"
                  alt="도쿄의 거리와 도쿄 타워"
                  width={1000}
                  height={1500}
                />
                <span className="featured-example-copy">
                  <small>AI 실제 생성 예시 · 공개용 편집본</small>
                  <strong>도쿄 동쪽을 걷는 3일</strong>
                  <span>우에노 · 아사쿠사 · 야나카</span>
                  <span>번호 핀 22개 · 장소 사진 · 식당과 숙소 후보</span>
                  <b>키 없이 여행책 펼치기 →</b>
                </span>
              </button>
              <details className="legacy-examples">
                <summary>다른 구성 예시</summary>
                <p>
                  초기 화면 구성 체험용입니다. 실제 장소 조사와 사진·번호 핀은
                  위 도쿄 여행책에서 확인하세요.
                </p>
                <div className="example-grid">
                  {examples.map((e, i) => (
                    <button
                      className={"example-card example-" + i}
                      key={e.id}
                      onClick={() => openExample(i)}
                    >
                      <div className="example-illustration">
                        <span className="example-label">
                          {i === 0
                            ? "한 도시에서, 조금 더 깊이"
                            : "여러 도시를, 하나의 여정으로"}
                        </span>
                        <span className="example-name">
                          {i === 0 ? "Hiroshima" : "Türkiye"}
                        </span>
                        <span className="example-days">
                          {e.days.length}일의 기록
                        </span>
                      </div>
                      <div className="example-caption">
                        <div>
                          <h3>{e.title}</h3>
                          <p>
                            {i === 0
                              ? "히로시마 · 미야지마 · 오노미치"
                              : "이스탄불 · 카파도키아 · 안탈리아"}
                          </p>
                        </div>
                        <ArrowRight size={23} />
                      </div>
                    </button>
                  ))}
                </div>
              </details>
              <p className="quiet-note">
                예시 여행은 기능 체험용이며, 최신 영업시간·교통·가격이 검증된
                일정이 아닙니다.
              </p>
            </section>
          </>
        )}
        {view === "create" && (
          <section className="create-layout">
            <aside>
              <button className="text-button" onClick={() => navigate("home")}>
                <ArrowLeft size={16} />
                돌아가기
              </button>
              <h1>
                어떤 여행을
                <br />
                꿈꾸고 계세요?
              </h1>
              <p>
                조금만 알려주시면,
                <br />
                나머지는 함께 채워갈게요.
              </p>
              <ol className="step-list">
                {["여행의 시작", "나만의 취향", "예산과 확정 일정"].map(
                  (s, i) => (
                    <li key={s}>
                      <button
                        aria-current={step === i ? "step" : undefined}
                        className={step === i ? "active" : ""}
                        onClick={() => goToStep(i)}
                      >
                        <span>{i + 1}</span>
                        {s}
                      </button>
                    </li>
                  ),
                )}
              </ol>
            </aside>
            <div className="form-panel">
              <p className="quiet-note" role="status">
                {draftStatus}
              </p>
              <p className="quiet-note">
                여행 조건과 예약 메모는 이 기기에 보관됩니다. 공용 기기에서는
                사용 후 입력 초안을 지워 주세요. API 키는 보관하지 않습니다.
              </p>
              <button
                className="text-button"
                type="button"
                onClick={() => {
                  if (
                    !window.confirm(
                      "입력 중인 여행 조건을 지울까요? 보관한 여행책과 진행 중인 생성 결과는 유지됩니다.",
                    )
                  )
                    return;
                  try {
                    localStorage.removeItem(draftKey);
                    setBrief({ ...blank, interests: [] });
                    setStep(0);
                    setInputErrors({});
                    setOutline(null);
                  } catch {
                    setDraftStatus(
                      "저장된 초안을 지우지 못했습니다. 브라우저 저장소 설정을 확인해 주세요.",
                    );
                  }
                }}
              >
                입력 초안 지우기
              </button>
              <p className="form-step">{step + 1} / 3</p>
              <h2>
                {
                  [
                    "여행의 기본을 정해볼까요",
                    "좋아하는 순간을 골라주세요",
                    "현실적인 계획을 위한 마지막 질문",
                  ][step]
                }
              </h2>
              {formGroups[step]}
              {Object.keys(inputErrors).length > 0 && (
                <p className="field-error" role="alert">
                  표시된 항목을 확인해 주세요.
                </p>
              )}
              {error && (
                <p className="field-error" role="alert">
                  {error}
                </p>
              )}
              <div className="form-actions">
                {step > 0 && (
                  <button
                    className="secondary"
                    onClick={() => setStep(step - 1)}
                  >
                    이전
                  </button>
                )}
                {step < 2 ? (
                  <button
                    className="primary"
                    onClick={() => goToStep(step + 1)}
                  >
                    다음 단계 <ArrowRight size={16} />
                  </button>
                ) : (
                  <button
                    className="primary"
                    disabled={!!busy}
                    onClick={generateOutline}
                  >
                    여행 골격 제안받기 <Compass size={17} />
                  </button>
                )}
              </div>
            </div>
          </section>
        )}
        {view === "outline" && outline && (
          <section className="content-wrap">
            <button className="text-button" onClick={() => navigate("create")}>
              <ArrowLeft size={16} />
              조건 수정
            </button>
            <h1>{outline.title}</h1>
            <p>{outline.summary}</p>
            <div className="outline-bases">
              {outline.bases.map((b, i) => (
                <div className="outline-base" key={i}>
                  <label>
                    숙박 거점
                    <input
                      value={b.city}
                      onChange={(e) =>
                        setOutline({
                          ...outline,
                          bases: outline.bases.map((x, j) =>
                            j === i ? { ...x, city: e.target.value } : x,
                          ),
                        })
                      }
                    />
                  </label>
                  <label>
                    숙박 일수
                    <input
                      type="number"
                      min="0"
                      max="30"
                      value={b.nights}
                      onChange={(e) =>
                        setOutline({
                          ...outline,
                          bases: outline.bases.map((x, j) =>
                            j === i
                              ? { ...x, nights: Number(e.target.value) }
                              : x,
                          ),
                        })
                      }
                    />
                  </label>
                  <p>{b.reason}</p>
                  <button
                    className="text-button"
                    onClick={() =>
                      setOutline({
                        ...outline,
                        bases: outline.bases.filter((_, j) => j !== i),
                      })
                    }
                  >
                    거점 삭제
                  </button>
                </div>
              ))}
            </div>
            <button
              className="secondary"
              onClick={() =>
                setOutline({
                  ...outline,
                  bases: [
                    ...outline.bases,
                    {
                      city: "",
                      nights: 1,
                      reason: "사용자 추가",
                      neighborhood: "",
                    },
                  ],
                })
              }
            >
              거점 추가
            </button>
            {outline.questions.length > 0 && (
              <div className="notice">
                <strong>더 알려주시면 좋은 내용</strong>
                <ul>
                  {outline.questions.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
                <textarea
                  aria-label="추가 답변"
                  placeholder="답변을 적으면 계획에 반영합니다."
                  value={brief.additionalAnswers || ""}
                  onChange={(e) => field("additionalAnswers", e.target.value)}
                />
              </div>
            )}
            <p>
              숙박 합계 {outline.bases.reduce((s, b) => s + b.nights, 0)}박 /
              여행 {datesBetween(brief.startDate, brief.endDate).length}일
            </p>
            <p className="quiet-note">
              기본 생성은 거점 조사{" "}
              {generationWorkload(brief, outline).research}회, 날짜별 일정{" "}
              {generationWorkload(brief, outline).days}회, 지도 위치 보완{" "}
              {generationWorkload(brief, outline).days}회, 예산·설명·검토 3회로
              총 {generationWorkload(brief, outline).calls}회의 단계 요청을
              진행합니다. 실패 후 재시도와 도구 내부 검색은 추가 사용량이 발생할
              수 있습니다. 날짜별 생성·수정 응답이 활동 검사를 통과하지 못하면
              한 차례 보완 요청을 합니다. 검토 후 자동 수정과 재검토가 최대 두
              차례씩 추가됩니다. 실제 비용은 사용 모델·입출력 길이·검색 사용량에
              따라 달라집니다.
            </p>
            <button
              className="primary"
              disabled={
                !!busy ||
                !outline.bases.length ||
                outline.bases.some((b) => !b.city) ||
                outline.bases.reduce((s, b) => s + b.nights, 0) !==
                  datesBetween(brief.startDate, brief.endDate).length - 1
              }
              onClick={() => generate(false)}
            >
              이 구성으로 가이드북 만들기 <BookOpen size={18} />
            </button>
            {trip && (
              <button className="secondary" onClick={() => navigate("work")}>
                완료된 초안 열기
              </button>
            )}
          </section>
        )}
        {view === "work" && trip && (
          <section className="workspace">
            <div className="workspace-toolbar">
              <button className="text-button" onClick={() => navigate("home")}>
                <ArrowLeft size={17} />
                처음으로
              </button>
              <details className="book-actions">
                <summary>보관·다운로드</summary>
                <div className="toolbar-actions">
                  <div
                    className="toolbar-action-group"
                    role="group"
                    aria-label="여행책 저장"
                  >
                    <button onClick={() => save()}>
                      <Save size={16} />이 브라우저에 보관
                    </button>
                    <button
                      disabled={accountBusy}
                      onClick={() => account("save")}
                    >
                      계정에 저장
                    </button>
                    {accountConflictId === trip.id && (
                      <button
                        disabled={accountBusy}
                        onClick={() => account("saveCopy")}
                      >
                        현재 수정본을 사본으로 계정에 저장
                      </button>
                    )}
                    <p>
                      현재 브라우저에 보관하거나, 로그인 후 다른 기기에서도
                      이어보세요.
                    </p>
                  </div>
                  <div
                    className="toolbar-action-group"
                    role="group"
                    aria-label="여행책 다운로드"
                  >
                    <button
                      onClick={() =>
                        downloadFile(
                          JSON.stringify(trip, null, 2),
                          "travel-backup.json",
                          "application/json",
                        )
                      }
                    >
                      수정용 백업
                    </button>
                    <button
                      className="primary small"
                      onClick={() => {
                        setExportOpen(true);
                      }}
                    >
                      <Download size={16} />
                      가이드북 내려받기
                    </button>
                    <p>
                      백업은 다시 수정할 때, 가이드북은 여행 중 읽을 때
                      사용하세요.
                    </p>
                  </div>
                </div>
              </details>
            </div>
            <div className="work-tabs">
              <button
                className={tab === "guide" ? "active" : ""}
                onClick={() => setTab("guide")}
              >
                <BookOpen size={17} />
                가이드북
              </button>
              <button
                className={tab === "edit" ? "active" : ""}
                onClick={() => setTab("edit")}
              >
                일정 다듬기
              </button>
              <button
                className={tab === "ledger" ? "active" : ""}
                onClick={() => setTab("ledger")}
              >
                <Wallet size={17} />
                가계부·정산
              </button>
              <span>{trip.isExample ? "키 없는 예시 체험" : trip.status}</span>
            </div>
            <div hidden={tab !== "edit"} className="book-edit-tools">
              <div className="guide-enrich-banner">
                <div>
                  <strong>동선에서, 한 권의 가이드북으로</strong>
                  <p>
                    일정은 그대로 두고 장소 해설·맛집·술집을 보강합니다. 연결한
                    AI를 사용하며 API 이용 시 비용이 발생할 수 있습니다.
                  </p>
                </div>
                <button
                  className="primary"
                  disabled={!!busy}
                  onClick={enrichBook}
                >
                  가이드북 내용 보강
                </button>
              </div>
              <PlacePhotoEnrichment
                key={`photos-${trip.id}`}
                trip={trip}
                onComplete={() => {
                  const current = tripRef.current;
                  return current?.id === trip.id ? save(current) : false;
                }}
                onChange={(update) => {
                  const current = tripRef.current;
                  if (!current || current.id !== trip.id) return;
                  setTrip({
                    ...current,
                    visuals: update(
                      current.visuals ?? { photos: [], places: [] },
                    ),
                  });
                }}
              />
              <GuideVisualEditor
                key={trip.id}
                trip={trip}
                onChange={(update) => {
                  const current = tripRef.current;
                  if (!current || current.id !== trip.id) return;
                  setTrip({
                    ...current,
                    visuals: update(
                      current.visuals ?? { photos: [], places: [] },
                    ),
                  });
                }}
              />
            </div>
            {tab === "ledger" ? (
              <TravelLedger
                key={trip.id}
                trip={trip}
                onChange={(ledger) => {
                  const current = tripRef.current;
                  if (!current || current.id !== trip.id) return false;
                  const next = {
                    ...current,
                    ledger,
                    version: current.version + 1,
                    updatedAt: new Date().toISOString(),
                  };
                  if (!save(next)) return false;
                  setTrip(next);
                  return true;
                }}
              />
            ) : tab === "guide" ? (
              <>
                <GuidebookView
                  key={`reader-${trip.id}`}
                  trip={trip}
                  renderMap={(index, initiallyOpen) => (
                    <LiveDayMap
                      trip={trip}
                      index={index}
                      initiallyOpen={initiallyOpen}
                      onPlaces={(places) => {
                        const current = tripRef.current;
                        if (
                          !current ||
                          current.id !== trip.id ||
                          !places.length
                        )
                          return;
                        const visuals = current.visuals ?? {
                          photos: [],
                          places: [],
                        };
                        setTrip({
                          ...current,
                          visuals: {
                            ...visuals,
                            places: [
                              ...visuals.places.filter(
                                (p) =>
                                  !places.some(
                                    (next) => next.activityId === p.activityId,
                                  ),
                              ),
                              ...places,
                            ].slice(0, 300),
                          },
                        });
                      }}
                    />
                  )}
                />
              </>
            ) : (
              <div className="editor">
                <aside>
                  <h2>날짜별 일정</h2>
                  {trip.days.map((d, i) => (
                    <button
                      key={d.date}
                      className={day === i ? "active" : ""}
                      onClick={() => {
                        revisionContext.current++;
                        setDay(i);
                        setCandidate(null);
                      }}
                    >
                      <span>Day {i + 1}</span>
                      {d.city}
                      <small>{d.date}</small>
                    </button>
                  ))}
                </aside>
                <div className="editor-main">
                  <h2>{trip.days[day]?.title}</h2>
                  <p>
                    고정 항목은 AI 재생성 시 보존됩니다. 수동 수정 후에는
                    영업시간과 동선을 다시 확인해 주세요.
                  </p>
                  <p className="quiet-note">
                    앞으로·뒤로 이동하면 이웃 활동과 시작 시간을 교환합니다.
                    체류 시간과 이동 정보는 유지되므로 아래 자동 검사와 동선을
                    확인해 주세요.
                  </p>
                  {trip.days[day]?.activities.map((a, i) => (
                    <div className="edit-card" key={a.id}>
                      <div className="edit-top">
                        <input
                          aria-label={`활동 ${i + 1} 시간`}
                          type="time"
                          value={a.time}
                          disabled={a.locked}
                          onChange={(e) => {
                            const next = structuredClone(trip);
                            next.days[day].activities[i].time = e.target.value;
                            updateTrip(next);
                          }}
                        />
                        <button
                          aria-label={a.locked ? "고정 해제" : "일정 고정"}
                          disabled={(trip.brief.fixedEvents || []).some(
                            (event) => a.id === `reserved-${event.id}`,
                          )}
                          title={
                            (trip.brief.fixedEvents || []).some(
                              (event) => a.id === `reserved-${event.id}`,
                            )
                              ? "여행 조건에서 등록한 확정 일정입니다."
                              : undefined
                          }
                          onClick={() => {
                            const next = structuredClone(trip);
                            next.days[day].activities[i].locked = !a.locked;
                            updateTrip(next);
                          }}
                        >
                          {a.locked ? (
                            <LockKeyhole size={17} />
                          ) : (
                            <Unlock size={17} />
                          )}
                        </button>
                        <button
                          aria-label="활동 삭제"
                          disabled={a.locked}
                          onClick={() => {
                            const next = structuredClone(trip);
                            next.days[day].activities.splice(i, 1);
                            updateTrip(next);
                          }}
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                      <input
                        aria-label={`활동 ${i + 1} 이름`}
                        disabled={a.locked}
                        value={a.title}
                        onChange={(e) => {
                          const next = structuredClone(trip);
                          next.days[day].activities[i].title = e.target.value;
                          delete next.days[day].activities[i].placeName;
                          delete next.days[day].activities[i].searchNames;
                          delete next.days[day].activities[i].placeCity;
                          updateTrip(next);
                        }}
                      />
                      <textarea
                        aria-label={`활동 ${i + 1} 설명`}
                        disabled={a.locked}
                        value={a.description}
                        onChange={(e) => {
                          const next = structuredClone(trip);
                          next.days[day].activities[i].description =
                            e.target.value;
                          updateTrip(next);
                        }}
                      />
                      <label>
                        체류 시간 · 분
                        <input
                          aria-label={`활동 ${i + 1} 체류 시간`}
                          type="number"
                          min="0"
                          max="1440"
                          step="1"
                          value={a.duration}
                          disabled={a.locked}
                          onChange={(e) => {
                            const duration = Number(e.target.value);
                            if (
                              !Number.isInteger(duration) ||
                              duration < 0 ||
                              duration > 1440
                            )
                              return;
                            const next = structuredClone(trip);
                            next.days[day].activities[i].duration = duration;
                            updateTrip(next);
                          }}
                        />
                      </label>
                      <div className="hero-actions">
                        {([-1, 1] as const).map((direction) => (
                          <button
                            key={direction}
                            className="text-button"
                            aria-label={`활동 ${i + 1} ${direction === -1 ? "앞으로" : "뒤로"}`}
                            disabled={
                              a.locked ||
                              !trip.days[day].activities[i + direction] ||
                              trip.days[day].activities[i + direction]?.locked
                            }
                            onClick={() => {
                              updateTrip(moveActivity(trip, day, i, direction));
                              setCandidate(null);
                              setNotice(
                                "활동 순서와 시작 시간을 교환했습니다. 이동 정보와 시간 겹침을 확인해 주세요.",
                              );
                            }}
                          >
                            {direction === -1 ? "앞으로" : "뒤로"}
                          </button>
                        ))}
                      </div>
                      <CostEditor
                        activity={a}
                        currency={trip.brief.currency}
                        index={i}
                        onChange={(activity) => {
                          const next = structuredClone(trip);
                          next.days[day].activities[i] = activity;
                          updateTrip(next);
                        }}
                      />
                    </div>
                  ))}
                  <button
                    className="secondary"
                    onClick={() => {
                      const next = structuredClone(trip);
                      next.days[day].activities.push({
                        id: crypto.randomUUID(),
                        time: "18:00",
                        duration: 60,
                        title: "새 일정",
                        kind: "휴식",
                        description: "",
                        reason: "사용자 추가",
                        transport: "",
                        cost: null,
                        costStatus: "미확인",
                        locked: false,
                        sourceIds: [],
                        alternative: "",
                      });
                      updateTrip(next);
                    }}
                  >
                    <Plus size={16} />
                    일정 추가
                  </button>
                  <div className="notice">
                    <strong>자동 검사</strong>
                    {validateTrip(trip).length ? (
                      <ul>
                        {validateTrip(trip).map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ul>
                    ) : (
                      <p>
                        날짜·시간·숙박 합계에서 충돌이 발견되지 않았습니다. 실제
                        영업·운행 검증은 별도로 필요합니다.
                      </p>
                    )}
                  </div>
                  <div className="revision-box">
                    <h3>이 하루만 다시 계획하기</h3>
                    <textarea
                      placeholder="걷는 시간을 줄이고, 카페에서 쉬는 시간을 늘려주세요."
                      value={request}
                      onChange={(e) => setRequest(e.target.value)}
                    />
                    <button
                      className="primary"
                      disabled={!!busy || !request.trim()}
                      onClick={revise}
                    >
                      수정안 만들기
                    </button>
                    {candidate && (
                      <div className="comparison">
                        <h3>변경 전 / 수정 제안</h3>
                        <div>
                          <ul>
                            {trip.days[day].activities.map((a) => (
                              <li key={a.id}>
                                {a.time} {a.title}
                              </li>
                            ))}
                          </ul>
                          <ul>
                            {candidate.days
                              .find((d) => d.date === trip.days[day].date)
                              ?.activities.map((a) => (
                                <li key={a.id}>
                                  {a.time} {a.title}
                                  <small>{a.reason}</small>
                                </li>
                              ))}
                          </ul>
                        </div>
                        <button
                          className="primary"
                          onClick={() => {
                            updateTrip(candidate);
                            setRequest("");
                            setNotice("수정안을 적용했습니다.");
                          }}
                        >
                          적용
                        </button>
                        <button
                          className="secondary"
                          onClick={() => setCandidate(null)}
                        >
                          취소
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        )}
        {view === "library" && (
          <section className="content-wrap">
            {recoveryBackup !== null && (
              <div role="status">
                <p>
                  형식이 맞지 않는 저장본의 원본을 보존했습니다. 복구용 파일은
                  개인정보를 포함할 수 있으므로 직접 보관해 주세요.
                </p>
                <button
                  className="secondary"
                  onClick={() =>
                    downloadFile(
                      recoveryBackup,
                      "travel-recovery.json",
                      "application/json",
                    )
                  }
                >
                  복구용 JSON 다운로드
                </button>
              </div>
            )}
            <div className="section-heading">
              <div>
                <p>다시 펼쳐볼 여행</p>
                <h1>내 여행책</h1>
              </div>
              <button
                className="secondary"
                onClick={() => importRef.current?.click()}
              >
                <Upload size={17} />
                수정용 백업 불러오기
              </button>
            </div>
            <input
              ref={importRef}
              hidden
              type="file"
              accept=".json,application/json"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  if (f.size > 3000000)
                    throw new Error("파일은 3MB 이하만 불러올 수 있습니다.");
                  const t = tripSchema.parse(JSON.parse(await f.text()));
                  save(t);
                } catch {
                  setError("지원하는 여행 JSON 파일이 아닙니다.");
                }
                e.target.value = "";
              }}
            />
            {!library.length ? (
              <div className="empty-state">
                <BookOpen size={40} />
                <h2>아직 첫 장을 쓰기 전이에요</h2>
                <p>예시를 보관하거나 새 여행을 만들어 보세요.</p>
                <button className="primary" onClick={startNewTrip}>
                  여행 만들기
                </button>
              </div>
            ) : (
              <div className="library-list">
                {library.map((t) => (
                  <div key={t.id}>
                    <button
                      onClick={() => {
                        setTrip(t);
                        setDay(0);
                        navigate("work");
                      }}
                    >
                      <BookOpen />
                      <span>
                        <strong>{t.title}</strong>
                        <small>
                          {t.brief.startDate} / {t.days.length}일 / 버전{" "}
                          {t.version}
                        </small>
                      </span>
                    </button>
                    <button
                      aria-label={`${t.title} 삭제`}
                      onClick={() => {
                        if (recoveryBlocked.current) {
                          setError(
                            "원본 보호를 위해 삭제를 중단했습니다. 복구용 JSON을 내려받고 저장 공간을 확보해 주세요.",
                          );
                          return;
                        }
                        if (
                          !window.confirm(
                            "이 브라우저에 보관한 여행을 삭제할까요?",
                          )
                        )
                          return;
                        const next = library.filter((x) => x.id !== t.id);
                        localStorage.setItem(
                          "travel-books-v1",
                          JSON.stringify(next),
                        );
                        setLibrary(next);
                      }}
                    >
                      <Trash2 size={17} />
                    </button>
                    <button
                      aria-label={`${t.title} 복제`}
                      onClick={() =>
                        save({
                          ...structuredClone(t),
                          id: crypto.randomUUID(),
                          accountSync: undefined,
                          title: t.title + " (사본)",
                          version: 1,
                          updatedAt: new Date().toISOString(),
                        })
                      }
                    >
                      복제
                    </button>
                    {signedIn && (
                      <button
                        disabled={accountBusy}
                        aria-label={`${t.title} 계정에서도 삭제`}
                        onClick={() => {
                          if (
                            window.confirm(
                              "로그인한 계정의 이 여행과 모든 저장 버전, 이 브라우저의 보관본을 삭제할까요? 되돌릴 수 없습니다.",
                            )
                          )
                            void account("delete", t);
                        }}
                      >
                        계정에서도 삭제
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            <div className="account-box">
              <h2>다른 기기에서도 이어보기</h2>
              <p>
                이메일로 로그인하면 계정에 저장한 여행을 불러올 수 있습니다. API
                키는 계정에 저장하지 않습니다.
              </p>
              {!authReady && (
                <p role="status">로그인 상태를 확인하고 있습니다…</p>
              )}
              {authReady && !signedIn && (
                <>
                  <label>
                    이메일
                    <input
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </label>
                  <button
                    disabled={accountBusy}
                    className="secondary"
                    onClick={() => account("login")}
                  >
                    로그인 링크 받기
                  </button>
                </>
              )}
              {authReady && signedIn && (
                <>
                  <button
                    disabled={accountBusy}
                    className="secondary"
                    onClick={() => account("load")}
                  >
                    계정 여행 불러오기
                  </button>
                  <button
                    disabled={accountBusy}
                    className="secondary"
                    onClick={() => account("logout")}
                  >
                    로그아웃
                  </button>
                </>
              )}
            </div>
          </section>
        )}
      </main>
      <footer className="site-footer">
        <span>여행의 결</span>
        <p>계획은 꼼꼼하게, 여행은 나답게.</p>
        <small>AI의 제안은 출발 전 확인이 필요합니다.</small>
      </footer>
      {demoOpen && (
        <DemoWalkthrough
          onClose={() => setDemoOpen(false)}
          onOpenExample={() => {
            setDemoOpen(false);
            openExample(0);
          }}
        />
      )}
      {exportOpen && trip && (
        <ExportDialog trip={trip} onClose={() => setExportOpen(false)} />
      )}
      <Dialog.Root open={keyOpen} onOpenChange={setKeyOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="modal-overlay" />
          <Dialog.Content className="modal">
            <Dialog.Title>AI 연결 설정</Dialog.Title>
            <Dialog.Description>
              {chatGPT.available
                ? "여행 계획에 사용할 AI를 연결해 주세요. 이 PC에서는 ChatGPT 구독 또는 개인 Claude API 키를 사용할 수 있습니다."
                : "여행 계획에 사용할 개인 Claude API 키를 연결해 주세요. 예시 여행책은 키 없이 열 수 있습니다."}
            </Dialog.Description>
            {chatGPT.available && (
              <ChatGPTConnection
                status={chatGPT}
                onChange={setChatGPT}
                disabled={!!busy}
              />
            )}
            {chatGPT.connected && (
              <p className="notice-box">
                여행 생성은 ChatGPT 구독을 사용합니다. Claude API로 만들려면
                ChatGPT 연결을 먼저 해제해 주세요.
              </p>
            )}
            <h3>나의 Claude API 키</h3>
            <p>
              키는 현재 탭의 메모리에만 보관하며 다른 방문자와 공유하지
              않습니다. 호출 시 앱 서버를 거쳐 Anthropic에 전달하고,
              새로고침하면 지워집니다.
            </p>
            {keyVerified ? (
              <div className="key-connection-status" role="status">
                <Check size={24} aria-hidden="true" />
                <div>
                  <strong>Claude API 연결 완료</strong>
                  <p>
                    현재 탭에서 이 키를 사용할 수 있습니다. 다시 입력하실 필요가
                    없습니다.
                  </p>
                  <small>
                    모델 접근을 확인한 상태이며, 실제 생성에는 사용량 한도 등이
                    적용됩니다.
                  </small>
                </div>
              </div>
            ) : (
              <label>
                API 키
                <input
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  value={key}
                  disabled={!!busy}
                  onChange={(e) => {
                    setKey(e.target.value);
                    setKeyVerified(false);
                    setKeyError("");
                  }}
                  placeholder="본인의 Anthropic API 키"
                />
              </label>
            )}
            {keyError && <p role="alert">{keyError}</p>}
            <p className="quiet-note">
              사용 요금은 키 소유자의 Anthropic 계정에 청구됩니다. Claude 웹
              구독과 API 사용은 별도입니다. 공용 키는 제공하지 않습니다.
            </p>
            <a
              href="https://platform.claude.com/settings/keys"
              target="_blank"
              rel="noreferrer"
            >
              Claude Console에서 API 키 관리 ↗
            </a>
            <div className="modal-actions">
              <button
                className="secondary"
                disabled={!!busy}
                onClick={() => {
                  setKey("");
                  setKeyVerified(false);
                  setKeyError("");
                  setNotice("API 키를 메모리에서 지웠습니다.");
                }}
              >
                {keyVerified ? "연결 해제" : "키 지우기"}
              </button>
              {keyVerified ? (
                <button
                  className="secondary"
                  disabled={!!busy}
                  onClick={() => {
                    setKeyVerified(false);
                    setKeyError("");
                    setNotice("");
                  }}
                >
                  키 변경
                </button>
              ) : (
                <button
                  className="primary"
                  disabled={!key || !!busy}
                  onClick={async () => {
                    setBusy("키 연결을 확인하고 있습니다");
                    setKeyError("");
                    setNotice("");
                    try {
                      const result = await callAgent("check", {}, true);
                      if (result.connected !== true)
                        throw new Error(
                          "연결 상태를 확인하지 못했습니다. 다시 시도해 주세요.",
                        );
                      setKeyVerified(true);
                      setNotice(
                        "Claude 모델 접근을 확인했습니다. 실제 생성 결과는 별도로 확인해 주세요.",
                      );
                      setKeyOpen(false);
                    } catch (e) {
                      setKeyVerified(false);
                      setKeyError(e instanceof Error ? e.message : "연결 실패");
                    } finally {
                      setBusy("");
                    }
                  }}
                >
                  연결 확인
                </button>
              )}
              <button className="secondary" onClick={() => setKeyOpen(false)}>
                닫기
              </button>
            </div>
            <Dialog.Close className="modal-close" aria-label="설정 닫기">
              <X size={20} />
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {busy && (
        <div className="progress-panel" role="status">
          <LoaderCircle className="spin" size={24} />
          <div>
            <strong>{busy}</strong>
            {events.map((e) => (
              <small key={e}>{e}</small>
            ))}
          </div>
          <button
            onClick={() => {
              stopped.current = true;
              controller.current?.abort();
              setNotice("요청을 중단했습니다. 완료된 결과는 유지됩니다.");
            }}
          >
            중단
          </button>
        </div>
      )}
    </>
  );
}
