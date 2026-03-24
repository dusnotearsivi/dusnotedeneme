"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import type {
  AttemptState,
  ExamPageData,
  ExamQuestion,
  LeaderboardEntry,
  OptionKey,
} from "@/lib/types";

type JoinFormState = {
  fullName: string;
  email: string;
  school: string;
};

type SaveStatus = "idle" | "saving" | "saved" | "error";

type SummaryRow = {
  subject: string;
  total: number;
  correct: number;
  wrong: number;
  blank: number;
};

const STORAGE_PREFIX = "dusnote-attempt:";

function formatClock(totalSeconds: number) {
  const clamped = Math.max(0, totalSeconds);
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;

  return [hours, minutes, seconds]
    .map((value) => value.toString().padStart(2, "0"))
    .join(":");
}

function buildStorageKey(slug: string) {
  return `${STORAGE_PREFIX}${slug}`;
}

function buildSubjectSummary(
  questions: ExamPageData["exam"]["questions"],
  answers: Record<string, OptionKey | undefined>,
): SummaryRow[] {
  const rows = new Map<string, SummaryRow>();

  for (const question of questions) {
    const current =
      rows.get(question.subject) ?? {
        subject: question.subject,
        total: 0,
        correct: 0,
        wrong: 0,
        blank: 0,
      };

    current.total += 1;

    const answer = answers[question.id];

    if (!answer) {
      current.blank += 1;
    } else if (answer === question.correctOption) {
      current.correct += 1;
    } else {
      current.wrong += 1;
    }

    rows.set(question.subject, current);
  }

  return Array.from(rows.values()).sort((left, right) => right.correct - left.correct);
}

function optionStyle(
  question: ExamQuestion,
  selected: OptionKey | undefined,
  optionKey: OptionKey,
  revealAnswers: boolean,
) {
  if (!revealAnswers) {
    if (selected === optionKey) {
      return "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)]";
    }

    return "border-white/60 bg-white text-[var(--ink)] hover:-translate-y-0.5 hover:border-[var(--ink)]/20 hover:shadow-[0_18px_40px_rgba(15,23,42,0.08)]";
  }

  if (optionKey === question.correctOption) {
    return "border-emerald-600 bg-emerald-600 text-white";
  }

  if (optionKey === selected) {
    return "border-rose-500 bg-rose-500 text-white";
  }

  return "border-white/60 bg-white/75 text-[var(--muted)]";
}

function metricCards(entries: Array<{ label: string; value: string; accent?: string }>) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {entries.map((entry) => (
        <div
          key={entry.label}
          className="rounded-[1.4rem] border border-[var(--line)] bg-[var(--paper)] p-5"
        >
          <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">
            {entry.label}
          </p>
          <p className={`mt-3 text-3xl font-semibold ${entry.accent ?? "text-[var(--ink)]"}`}>
            {entry.value}
          </p>
        </div>
      ))}
    </div>
  );
}

function leaderboardTable(entries: LeaderboardEntry[]) {
  if (!entries.length) {
    return (
      <div className="rounded-[1.5rem] border border-[var(--line)] bg-[var(--paper)] p-5 text-sm text-[var(--muted)]">
        Henüz sıralama verisi oluşmadı.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-[1.5rem] border border-[var(--line)] bg-[var(--paper)]">
      <div className="grid grid-cols-[4rem_1fr_6rem_6rem] gap-3 border-b border-[var(--line)] px-4 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">
        <span>Sıra</span>
        <span>Aday</span>
        <span>Net</span>
        <span>Süre</span>
      </div>
      {entries.map((entry) => (
        <div
          key={`${entry.ranking ?? "na"}-${entry.fullName}`}
          className="grid grid-cols-[4rem_1fr_6rem_6rem] gap-3 border-b border-[var(--line)] px-4 py-3 text-sm text-[var(--ink)] last:border-b-0"
        >
          <span className="font-semibold">{entry.ranking ?? "-"}</span>
          <span className="truncate">{entry.fullName}</span>
          <span>{entry.netScore.toFixed(2)}</span>
          <span>{entry.elapsedSeconds ? formatClock(entry.elapsedSeconds) : "-"}</span>
        </div>
      ))}
    </div>
  );
}

export function ExamRunner({ initialData }: { initialData: ExamPageData }) {
  const { exam, session, mode } = initialData;
  const [attempt, setAttempt] = useState<AttemptState | null>(null);
  const [joinForm, setJoinForm] = useState<JoinFormState>({
    fullName: "",
    email: "",
    school: "",
  });
  const [answers, setAnswers] = useState<Record<string, OptionKey | undefined>>({});
  const [flaggedQuestions, setFlaggedQuestions] = useState<Record<string, boolean>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [clientNowMs, setClientNowMs] = useState(() => Date.now());
  const [serverOffsetMs, setServerOffsetMs] = useState(
    new Date(initialData.serverNow).getTime() - Date.now(),
  );
  const [isRestoring, setIsRestoring] = useState(mode === "live");
  const [isJoining, setIsJoining] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const storageKey = buildStorageKey(exam.slug);
  const startRequestRef = useRef(false);
  const submitRequestRef = useRef(false);
  const nowMs = clientNowMs + serverOffsetMs;
  const activeSession = attempt?.session ?? session;
  const startsAtMs = activeSession ? new Date(activeSession.startsAt).getTime() : 0;
  const endsAtMs = activeSession ? new Date(activeSession.endsAt).getTime() : 0;
  const secondsUntilStart = activeSession ? Math.max(0, Math.floor((startsAtMs - nowMs) / 1000)) : 0;
  const remainingSeconds = activeSession ? Math.max(0, Math.floor((endsAtMs - nowMs) / 1000)) : 0;
  const sessionEnded = Boolean(activeSession) && nowMs >= endsAtMs;
  const canJoin = Boolean(
    joinForm.fullName.trim().length >= 3 && joinForm.email.trim().toLowerCase().includes("@"),
  );

  const currentQuestion = exam.questions[currentIndex];
  const subjectSummary = useMemo(
    () => buildSubjectSummary(exam.questions, answers),
    [answers, exam.questions],
  );

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setClientNowMs(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    if (mode !== "live") {
      setIsRestoring(false);
      return;
    }

    const token = window.localStorage.getItem(storageKey);

    if (!token) {
      setIsRestoring(false);
      return;
    }

    const restore = async () => {
      try {
        const response = await fetch(`/api/attempts/${token}`, {
          cache: "no-store",
        });

        if (!response.ok) {
          window.localStorage.removeItem(storageKey);
          setIsRestoring(false);
          return;
        }

        const payload = (await response.json()) as AttemptState;

        if (payload.exam.slug !== exam.slug) {
          window.localStorage.removeItem(storageKey);
          setIsRestoring(false);
          return;
        }

        setAttempt(payload);
        setAnswers(payload.answers);
        setJoinForm((previous) => ({
          ...previous,
          fullName: payload.participant.fullName,
          email: payload.participant.email,
          school: payload.participant.school ?? "",
        }));
        setServerOffsetMs(new Date(payload.serverNow).getTime() - Date.now());
      } finally {
        setIsRestoring(false);
      }
    };

    void restore();
  }, [exam.slug, mode, storageKey]);

  useEffect(() => {
    if (!attempt) {
      return;
    }

    setAnswers(attempt.answers);
    setServerOffsetMs(new Date(attempt.serverNow).getTime() - Date.now());
  }, [attempt]);

  useEffect(() => {
    if (mode !== "live" || !attempt) {
      return;
    }

    const intervalId = window.setInterval(async () => {
      try {
        const response = await fetch(`/api/attempts/${attempt.participantToken}`, {
          cache: "no-store",
        });

        if (!response.ok) {
          return;
        }

        const payload = (await response.json()) as AttemptState;
        setAttempt(payload);
      } catch {
        return;
      }
    }, 20_000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [attempt, mode]);

  useEffect(() => {
    if (mode !== "live" || !attempt || !activeSession) {
      return;
    }

    const intervalId = window.setInterval(() => {
      const liveNow = Date.now() + serverOffsetMs;

      if (
        attempt.participant.status === "registered" &&
        liveNow >= new Date(activeSession.startsAt).getTime() &&
        !startRequestRef.current
      ) {
        startRequestRef.current = true;
        void fetch(`/api/attempts/${attempt.participantToken}/start`, {
          method: "POST",
        })
          .then((response) => response.json())
          .then((payload: AttemptState) => {
            setAttempt(payload);
          })
          .finally(() => {
            startRequestRef.current = false;
          });
      }

      if (
        attempt.participant.status !== "submitted" &&
        liveNow >= new Date(activeSession.endsAt).getTime() &&
        !submitRequestRef.current
      ) {
        submitRequestRef.current = true;
        void fetch(`/api/attempts/${attempt.participantToken}/submit`, {
          method: "POST",
        })
          .then((response) => response.json())
          .then((payload: AttemptState) => {
            setAttempt(payload);
          })
          .finally(() => {
            submitRequestRef.current = false;
          });
      }
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [activeSession, attempt, mode, serverOffsetMs]);

  async function handleJoin() {
    if (!canJoin || mode !== "live") {
      return;
    }

    setIsJoining(true);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/exams/${exam.slug}/join`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fullName: joinForm.fullName.trim(),
          email: joinForm.email.trim().toLowerCase(),
          school: joinForm.school.trim() || null,
        }),
      });

      const payload = (await response.json()) as AttemptState | { message: string };

      if (!response.ok) {
        throw new Error("message" in payload ? payload.message : "Join request failed.");
      }

      const next = payload as AttemptState;
      window.localStorage.setItem(storageKey, next.participantToken);
      setAttempt(next);
      setAnswers(next.answers);
      setServerOffsetMs(new Date(next.serverNow).getTime() - Date.now());
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Oturuma katılım başarısız.");
    } finally {
      setIsJoining(false);
    }
  }

  async function persistAnswer(questionKey: string, selectedOption: OptionKey | null) {
    if (mode !== "live" || !attempt) {
      return;
    }

    setSaveStatus("saving");

    try {
      const response = await fetch(`/api/attempts/${attempt.participantToken}/answers`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          questionKey,
          selectedOption,
        }),
      });

      const payload = (await response.json()) as { serverNow?: string; message?: string };

      if (!response.ok) {
        throw new Error(payload.message ?? "Answer save failed.");
      }

      if (payload.serverNow) {
        setServerOffsetMs(new Date(payload.serverNow).getTime() - Date.now());
      }

      setSaveStatus("saved");
      window.setTimeout(() => {
        setSaveStatus((current) => (current === "saved" ? "idle" : current));
      }, 1200);
    } catch (error) {
      setSaveStatus("error");
      setErrorMessage(error instanceof Error ? error.message : "Cevap kaydedilemedi.");
    }
  }

  function selectAnswer(option: OptionKey) {
    setAnswers((previous) => ({
      ...previous,
      [currentQuestion.id]: option,
    }));
    void persistAnswer(currentQuestion.id, option);
  }

  function clearAnswer() {
    setAnswers((previous) => {
      const next = { ...previous };
      delete next[currentQuestion.id];
      return next;
    });
    void persistAnswer(currentQuestion.id, null);
  }

  async function submitAttempt() {
    if (mode !== "live" || !attempt || isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/attempts/${attempt.participantToken}/submit`, {
        method: "POST",
      });
      const payload = (await response.json()) as AttemptState | { message: string };

      if (!response.ok) {
        throw new Error("message" in payload ? payload.message : "Submit failed.");
      }

      const next = payload as AttemptState;
      setAttempt(next);
      setAnswers(next.answers);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Sınav teslim edilemedi.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (mode === "preview") {
    return (
      <section className="rounded-[2rem] border border-white/70 bg-white/92 p-8 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
        <span className="inline-flex rounded-full border border-[var(--line)] bg-[var(--paper-2)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.28em] text-[var(--muted)]">
          Preview Mode
        </span>
        <h2 className="mt-4 font-display text-4xl text-[var(--ink)]">
          Canlı akış için Supabase bağlantısı gerekiyor.
        </h2>
        <p className="mt-4 max-w-3xl text-base leading-7 text-[var(--muted)]">
          Bu proje artık production akışına göre çalışıyor. `NEXT_PUBLIC_SUPABASE_URL` ve
          `SUPABASE_SERVICE_ROLE_KEY` tanımlandığında katılımcı kaydı, server-synced sayaç,
          cevap autosave ve sonuç sıralaması aktif hale gelir.
        </p>
        <div className="mt-6">{metricCards([
          { label: "Soru", value: String(exam.questionCount) },
          { label: "Süre", value: `${exam.durationMinutes} dk` },
          { label: "Branş", value: String(exam.subjects.length) },
          { label: "Durum", value: "Hazır" },
        ])}</div>
      </section>
    );
  }

  if (isRestoring) {
    return (
      <section className="rounded-[2rem] border border-white/70 bg-white/92 p-8 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[var(--muted)]">
          Oturum aranıyor
        </p>
        <h2 className="mt-4 font-display text-4xl text-[var(--ink)]">
          Kayıtlı sınav denemeniz geri yükleniyor.
        </h2>
      </section>
    );
  }

  if (!activeSession) {
    return (
      <section className="rounded-[2rem] border border-white/70 bg-white/92 p-8 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[var(--muted)]">
          Planlanmış Oturum Yok
        </p>
        <h2 className="mt-4 font-display text-4xl text-[var(--ink)]">
          Bu sınav için henüz yayınlanmış canlı oturum bulunmuyor.
        </h2>
        <p className="mt-4 max-w-3xl text-base leading-7 text-[var(--muted)]">
          Session scripti ile yeni bir oturum açtıktan sonra öğrenciler bu sayfadan doğrudan
          katılabilir.
        </p>
      </section>
    );
  }

  if (!attempt) {
    if (activeSession.status === "finished" || sessionEnded) {
      return (
        <section className="rounded-[2rem] border border-white/70 bg-white/92 p-8 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
          <span className="inline-flex rounded-full border border-[var(--line)] bg-[var(--paper-2)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.28em] text-[var(--muted)]">
            Oturum Kapandı
          </span>
          <h2 className="mt-4 font-display text-4xl text-[var(--ink)]">
            Bu canlı oturumun çözüm süresi tamamlandı.
          </h2>
          <p className="mt-4 max-w-2xl text-base leading-7 text-[var(--muted)]">
            Yeni bir oturum açıldığında aynı sayfa üzerinden tekrar katılım sağlanabilir.
          </p>
        </section>
      );
    }

    return (
      <section className="rounded-[2rem] border border-white/70 bg-white/92 p-8 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
        <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-6">
            <span className="inline-flex rounded-full border border-[var(--line)] bg-[var(--paper-2)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.28em] text-[var(--muted)]">
              Canlı Oturum
            </span>
            <h2 className="font-display text-4xl text-[var(--ink)]">{activeSession.title}</h2>
            <p className="max-w-2xl text-base leading-7 text-[var(--muted)]">
              Oturuma katıldığınız anda denemeniz hesabınıza bağlı olarak açılır. Sayacınız
              sunucu saatine göre takip edilir; süre bittiğinde sınav otomatik teslim edilir.
            </p>
            {metricCards([
              { label: "Başlangıç", value: new Date(activeSession.startsAt).toLocaleString("tr-TR") },
              { label: "Bitiş", value: new Date(activeSession.endsAt).toLocaleString("tr-TR") },
              { label: "Puanlama", value: `1D - ${activeSession.wrongDeductionRatio}Y` },
              { label: "Durum", value: activeSession.status.toUpperCase() },
            ])}
          </div>

          <div className="rounded-[2rem] border border-[var(--line)] bg-[var(--paper)] p-6">
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">
                Oturuma Katıl
              </p>
              <h3 className="text-2xl font-semibold text-[var(--ink)]">Sınav kaydınızı oluşturun</h3>
            </div>
            <div className="mt-6 space-y-4">
              <label className="block space-y-2">
                <span className="text-sm font-medium text-[var(--ink)]">Ad soyad</span>
                <input
                  value={joinForm.fullName}
                  onChange={(event) =>
                    setJoinForm((previous) => ({ ...previous, fullName: event.target.value }))
                  }
                  className="w-full rounded-2xl border border-[var(--line)] bg-white px-4 py-3 text-[var(--ink)] outline-none transition focus:border-[var(--accent)] focus:ring-4 focus:ring-[var(--accent-soft)]"
                  placeholder="Örnek: Mehmet Kaya"
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-medium text-[var(--ink)]">E-posta</span>
                <input
                  type="email"
                  value={joinForm.email}
                  onChange={(event) =>
                    setJoinForm((previous) => ({ ...previous, email: event.target.value }))
                  }
                  className="w-full rounded-2xl border border-[var(--line)] bg-white px-4 py-3 text-[var(--ink)] outline-none transition focus:border-[var(--accent)] focus:ring-4 focus:ring-[var(--accent-soft)]"
                  placeholder="ornek@eposta.com"
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-medium text-[var(--ink)]">Fakülte / not</span>
                <input
                  value={joinForm.school}
                  onChange={(event) =>
                    setJoinForm((previous) => ({ ...previous, school: event.target.value }))
                  }
                  className="w-full rounded-2xl border border-[var(--line)] bg-white px-4 py-3 text-[var(--ink)] outline-none transition focus:border-[var(--accent)] focus:ring-4 focus:ring-[var(--accent-soft)]"
                  placeholder="Opsiyonel"
                />
              </label>
            </div>
            {errorMessage ? (
              <p className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {errorMessage}
              </p>
            ) : null}
            <button
              type="button"
              onClick={handleJoin}
              disabled={!canJoin || isJoining}
              className="mt-6 inline-flex w-full items-center justify-center rounded-full bg-[var(--ink)] px-6 py-3 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:shadow-[0_20px_40px_rgba(15,23,42,0.16)] disabled:cursor-not-allowed disabled:bg-[var(--muted)]"
            >
              {isJoining ? "Kaydınız oluşturuluyor" : "Canlı oturuma katıl"}
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (attempt.participant.status === "registered" && secondsUntilStart > 0) {
    return (
      <section className="rounded-[2rem] border border-white/70 bg-white/92 p-8 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
        <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-5">
            <span className="inline-flex rounded-full border border-[var(--line)] bg-[var(--paper-2)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.28em] text-[var(--muted)]">
              Bekleme Odası
            </span>
            <h2 className="font-display text-4xl text-[var(--ink)]">
              {attempt.participant.fullName}, oturum başlamak üzere.
            </h2>
            <p className="max-w-2xl text-base leading-7 text-[var(--muted)]">
              Sınav linkiniz ve kaydınız hazır. Başlangıç zamanı geldiğinde sayfa otomatik
              olarak sınav moduna geçer.
            </p>
            {metricCards([
              { label: "Başlangıca kalan", value: formatClock(secondsUntilStart) },
              { label: "Soru", value: String(exam.questionCount) },
              { label: "Süre", value: `${exam.durationMinutes} dk` },
              { label: "Puanlama", value: `1 - ${activeSession.wrongDeductionRatio}` },
            ])}
          </div>

          <div className="rounded-[2rem] border border-[var(--line)] bg-[var(--paper)] p-6">
            <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">Aday kartı</p>
            <h3 className="mt-3 text-2xl font-semibold text-[var(--ink)]">
              {attempt.participant.fullName}
            </h3>
            <p className="mt-2 text-sm text-[var(--muted)]">{attempt.participant.email}</p>
            <p className="mt-2 text-sm text-[var(--muted)]">
              Başlangıç: {new Date(activeSession.startsAt).toLocaleString("tr-TR")}
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (attempt.participant.status === "submitted") {
    return (
      <section className="space-y-8">
        <div className="rounded-[2rem] border border-white/70 bg-white/92 p-8 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-3">
              <span className="inline-flex rounded-full border border-[var(--line)] bg-[var(--paper-2)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-[var(--muted)]">
                Sonuç Ekranı
              </span>
              <h2 className="font-display text-4xl text-[var(--ink)]">
                {attempt.participant.fullName} denemeyi tamamladı.
              </h2>
              <p className="max-w-2xl text-base leading-7 text-[var(--muted)]">
                Sonuçlar sunucu üzerinden hesaplandı. Sıralama ve skor bilgisi katılımcı
                havuzu güncellendikçe otomatik yenilenir.
              </p>
            </div>
          </div>
        </div>

        {!attempt.resultsVisible ? (
          <section className="rounded-[2rem] border border-white/70 bg-white/92 p-8 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
            <h3 className="text-2xl font-semibold text-[var(--ink)]">Sonuçlar beklemede</h3>
            <p className="mt-3 max-w-2xl text-base leading-7 text-[var(--muted)]">
              Bu oturumda sonuçların görünmesi sınav sahibi tarafından ileri bir zamana
              ayarlanmış. Sayfa açık kaldıkça güncel durum otomatik kontrol edilir.
            </p>
          </section>
        ) : (
          <>
            {metricCards([
              { label: "Doğru", value: String(attempt.participant.correctCount), accent: "text-emerald-700" },
              { label: "Yanlış", value: String(attempt.participant.wrongCount), accent: "text-rose-700" },
              { label: "Boş", value: String(attempt.participant.blankCount) },
              { label: "Net", value: attempt.participant.netScore.toFixed(2) },
              { label: "Başarı", value: `%${attempt.participant.percentage.toFixed(2)}` },
              {
                label: "Sıralama",
                value: attempt.participant.ranking ? `#${attempt.participant.ranking}` : "-",
              },
              {
                label: "Süre",
                value: attempt.participant.elapsedSeconds
                  ? formatClock(attempt.participant.elapsedSeconds)
                  : "-",
              },
              { label: "Ham Puan", value: String(attempt.participant.score) },
            ])}

            <div className="grid gap-8 lg:grid-cols-[0.92fr_1.08fr]">
              <div className="space-y-8">
                <section className="rounded-[2rem] border border-white/70 bg-white/92 p-6 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
                  <h3 className="text-xl font-semibold text-[var(--ink)]">Canlı sıralama</h3>
                  <p className="mt-2 text-sm text-[var(--muted)]">
                    İlk 20 katılımcı gösterilir.
                  </p>
                  <div className="mt-5">{leaderboardTable(attempt.leaderboard)}</div>
                </section>

                <section className="rounded-[2rem] border border-white/70 bg-white/92 p-6 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
                  <h3 className="text-xl font-semibold text-[var(--ink)]">Branş kırılımı</h3>
                  <div className="mt-5 space-y-3">
                    {subjectSummary.map((row) => (
                      <div
                        key={row.subject}
                        className="rounded-[1.25rem] border border-[var(--line)] bg-[var(--paper)] p-4"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <p className="font-medium text-[var(--ink)]">{row.subject}</p>
                          <p className="text-sm text-[var(--muted)]">
                            {row.correct}/{row.total}
                          </p>
                        </div>
                        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white">
                          <div
                            className="h-full rounded-full bg-[var(--accent)]"
                            style={{ width: `${(row.correct / row.total) * 100}%` }}
                          />
                        </div>
                        <p className="mt-3 text-sm text-[var(--muted)]">
                          Yanlış: {row.wrong} · Boş: {row.blank}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>

                {activeSession.ctaUrl ? (
                  <section className="rounded-[2rem] border border-[var(--line)] bg-[var(--ink)] p-6 text-white shadow-[0_30px_80px_rgba(15,23,42,0.14)]">
                    <p className="text-xs uppercase tracking-[0.24em] text-white/60">
                      DUSNote CTA
                    </p>
                    <h3 className="mt-3 text-2xl font-semibold">
                      {activeSession.ctaTitle ?? "DUSNote ile devam edin"}
                    </h3>
                    <p className="mt-3 text-sm leading-6 text-white/75">
                      {activeSession.ctaDescription ??
                        "Analiz, tekrar planı ve geniş soru bankası için ana ürüne geçiş yapın."}
                    </p>
                    <a
                      href={activeSession.ctaUrl}
                      className="mt-5 inline-flex rounded-full bg-white px-5 py-3 text-sm font-semibold text-[var(--ink)] transition hover:-translate-y-0.5"
                    >
                      DUSNote&apos;a git
                    </a>
                  </section>
                ) : null}
              </div>

              <section className="rounded-[2rem] border border-white/70 bg-white/92 p-6 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
                <h3 className="text-xl font-semibold text-[var(--ink)]">Soru inceleme</h3>
                <p className="mt-2 text-sm text-[var(--muted)]">
                  Öğrenciye sınav sonrasında doğru cevap ve açıklamayı göstermek için.
                </p>
                <div className="mt-6 space-y-4">
                  {exam.questions.map((question) => {
                    const selected = answers[question.id];
                    const isCorrect = selected === question.correctOption;

                    return (
                      <article
                        key={question.id}
                        className="rounded-[1.5rem] border border-[var(--line)] bg-[var(--paper)] p-5"
                      >
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="inline-flex rounded-full bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--muted)]">
                            Soru {question.number}
                          </span>
                          <span className="inline-flex rounded-full bg-white px-3 py-1 text-xs text-[var(--muted)]">
                            {question.subject}
                          </span>
                          <span
                            className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                              !selected
                                ? "bg-white text-[var(--muted)]"
                                : isCorrect
                                  ? "bg-emerald-600 text-white"
                                  : "bg-rose-500 text-white"
                            }`}
                          >
                            {!selected ? "Boş" : isCorrect ? "Doğru" : "Yanlış"}
                          </span>
                        </div>
                        <p className="mt-4 text-base leading-7 text-[var(--ink)]">{question.prompt}</p>
                        <div className="mt-4 grid gap-3">
                          {question.options.map((option) => (
                            <div
                              key={`${question.id}-${option.key}`}
                              className={`rounded-2xl border px-4 py-3 text-sm leading-6 ${optionStyle(question, selected, option.key, true)}`}
                            >
                              <span className="mr-2 font-semibold">{option.key})</span>
                              {option.text}
                            </div>
                          ))}
                        </div>
                        <p className="mt-4 text-sm font-semibold text-[var(--ink)]">
                          Doğru cevap: {question.correctOption}
                        </p>
                        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                          {question.explanation}
                        </p>
                      </article>
                    );
                  })}
                </div>
              </section>
            </div>
          </>
        )}
      </section>
    );
  }

  return (
    <section className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="space-y-6">
        <div className="rounded-[2rem] border border-white/70 bg-white/92 p-6 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">
                Aktif Sınav
              </p>
              <h2 className="mt-2 font-display text-3xl text-[var(--ink)]">{exam.title}</h2>
              <p className="mt-2 text-sm text-[var(--muted)]">
                {currentQuestion.subject} · Soru {currentQuestion.number}/{exam.questionCount}
              </p>
            </div>
            <div className="rounded-[1.5rem] border border-[var(--line)] bg-[var(--paper)] px-5 py-4 text-right">
              <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">
                Kalan süre
              </p>
              <p className="mt-2 text-3xl font-semibold text-[var(--ink)]">
                {formatClock(remainingSeconds)}
              </p>
              <p className="mt-2 text-xs text-[var(--muted)]">
                {saveStatus === "saving"
                  ? "Kaydediliyor"
                  : saveStatus === "saved"
                    ? "Kaydedildi"
                    : saveStatus === "error"
                      ? "Kaydetme hatası"
                      : "Canlı kayıt aktif"}
              </p>
            </div>
          </div>

          {errorMessage ? (
            <p className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {errorMessage}
            </p>
          ) : null}

          <div className="mt-6 rounded-[1.5rem] border border-[var(--line)] bg-[var(--paper)] p-6">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex rounded-full bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--muted)]">
                {currentQuestion.section === "temel-bilimler" ? "Temel Bilimler" : "Klinik Bilimler"}
              </span>
              <span className="inline-flex rounded-full bg-white px-3 py-1 text-xs text-[var(--muted)]">
                {currentQuestion.subject}
              </span>
            </div>
            <p className="mt-5 text-lg leading-8 text-[var(--ink)]">{currentQuestion.prompt}</p>

            <div className="mt-6 grid gap-3">
              {currentQuestion.options.map((option) => (
                <button
                  key={`${currentQuestion.id}-${option.key}`}
                  type="button"
                  onClick={() => selectAnswer(option.key)}
                  className={`rounded-[1.5rem] border px-5 py-4 text-left text-sm leading-6 transition ${optionStyle(currentQuestion, answers[currentQuestion.id], option.key, false)}`}
                >
                  <span className="mr-2 font-semibold">{option.key})</span>
                  {option.text}
                </button>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={clearAnswer}
                className="rounded-full border border-[var(--line)] px-4 py-2 text-sm font-semibold text-[var(--ink)] transition hover:bg-white"
              >
                Cevabı temizle
              </button>
              <button
                type="button"
                onClick={() =>
                  setFlaggedQuestions((previous) => ({
                    ...previous,
                    [currentQuestion.id]: !previous[currentQuestion.id],
                  }))
                }
                className="rounded-full border border-[var(--line)] px-4 py-2 text-sm font-semibold text-[var(--ink)] transition hover:bg-white"
              >
                {flaggedQuestions[currentQuestion.id] ? "İşareti kaldır" : "Soruyu işaretle"}
              </button>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setCurrentIndex((previous) => Math.max(0, previous - 1))}
              disabled={currentIndex === 0}
              className="rounded-full border border-[var(--line)] px-5 py-3 text-sm font-semibold text-[var(--ink)] transition hover:bg-[var(--paper)] disabled:cursor-not-allowed disabled:text-[var(--muted)]"
            >
              Önceki soru
            </button>
            <button
              type="button"
              onClick={() =>
                setCurrentIndex((previous) => Math.min(exam.questionCount - 1, previous + 1))
              }
              disabled={currentIndex === exam.questionCount - 1}
              className="rounded-full border border-[var(--line)] px-5 py-3 text-sm font-semibold text-[var(--ink)] transition hover:bg-[var(--paper)] disabled:cursor-not-allowed disabled:text-[var(--muted)]"
            >
              Sonraki soru
            </button>
            <button
              type="button"
              onClick={submitAttempt}
              disabled={isSubmitting}
              className="rounded-full bg-[var(--ink)] px-5 py-3 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:shadow-[0_20px_40px_rgba(15,23,42,0.16)] disabled:cursor-not-allowed disabled:bg-[var(--muted)]"
            >
              {isSubmitting ? "Teslim ediliyor" : "Sınavı teslim et"}
            </button>
          </div>
        </div>
      </div>

      <aside className="space-y-6">
        <div className="rounded-[2rem] border border-white/70 bg-white/92 p-6 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
          <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">Aday kartı</p>
          <h3 className="mt-3 text-2xl font-semibold text-[var(--ink)]">
            {attempt.participant.fullName}
          </h3>
          <p className="mt-2 text-sm text-[var(--muted)]">{attempt.participant.email}</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-3 xl:grid-cols-1">
            <div className="rounded-[1.25rem] border border-[var(--line)] bg-[var(--paper)] p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
                Cevaplanan
              </p>
              <p className="mt-2 text-2xl font-semibold text-[var(--ink)]">
                {Object.values(answers).filter(Boolean).length}
              </p>
            </div>
            <div className="rounded-[1.25rem] border border-[var(--line)] bg-[var(--paper)] p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-[var(--muted)]">İşaretli</p>
              <p className="mt-2 text-2xl font-semibold text-[var(--ink)]">
                {Object.values(flaggedQuestions).filter(Boolean).length}
              </p>
            </div>
            <div className="rounded-[1.25rem] border border-[var(--line)] bg-[var(--paper)] p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-[var(--muted)]">Kalan</p>
              <p className="mt-2 text-2xl font-semibold text-[var(--ink)]">
                {exam.questionCount - Object.values(answers).filter(Boolean).length}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[2rem] border border-white/70 bg-white/92 p-6 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">Optik form</p>
              <h3 className="mt-2 text-2xl font-semibold text-[var(--ink)]">Soru geçişi</h3>
            </div>
            <span className="rounded-full bg-[var(--paper)] px-3 py-1 text-xs font-semibold text-[var(--muted)]">
              {currentIndex + 1}/{exam.questionCount}
            </span>
          </div>
          <div className="mt-5 grid grid-cols-5 gap-2">
            {exam.questions.map((question, index) => {
              const isCurrent = index === currentIndex;
              const isAnswered = Boolean(answers[question.id]);
              const isFlagged = Boolean(flaggedQuestions[question.id]);

              return (
                <button
                  key={question.id}
                  type="button"
                  onClick={() => setCurrentIndex(index)}
                  className={`rounded-2xl border px-3 py-3 text-sm font-semibold transition ${
                    isCurrent
                      ? "border-[var(--ink)] bg-[var(--ink)] text-white"
                      : isAnswered
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)]"
                        : isFlagged
                          ? "border-[var(--warning)] bg-[var(--warning-soft)] text-[var(--ink)]"
                          : "border-[var(--line)] bg-[var(--paper)] text-[var(--muted)] hover:bg-white"
                  }`}
                >
                  {question.number}
                </button>
              );
            })}
          </div>
        </div>
      </aside>
    </section>
  );
}
