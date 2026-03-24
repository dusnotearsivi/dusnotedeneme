import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ExamRunner } from "@/components/exam-runner";
import { getExamPageData } from "@/lib/exam-server";

type PageProps = {
  params: Promise<{
    slug: string;
  }>;
};

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const payload = await getExamPageData(slug);
  const exam = payload?.exam;

  if (!exam) {
    return {};
  }

  return {
    title: `${exam.title} | DUSNote Deneme`,
    description: exam.description,
  };
}

export default async function ExamPage({ params }: PageProps) {
  const { slug } = await params;
  const initialData = await getExamPageData(slug);

  if (!initialData) {
    notFound();
  }

  const { exam, session, mode } = initialData;

  return (
    <main className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 lg:px-10">
      <div className="mb-8 rounded-[2rem] border border-white/70 bg-white/92 px-6 py-8 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl space-y-3">
            <span className="inline-flex rounded-full border border-[var(--line)] bg-[var(--paper-2)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.28em] text-[var(--muted)]">
              {mode === "preview" ? "Preview" : "DUSNote Microsite"}
            </span>
            <h1 className="font-display text-4xl text-[var(--ink)] sm:text-5xl">
              {exam.title}
            </h1>
            <p className="max-w-2xl text-base leading-7 text-[var(--muted)]">
              {exam.subtitle}. Bu sayfa bağımsız bir internet sitesi olarak Vercel üzerinde
              yayınlanır ve öğrencileri ana uygulamaya taşımak için kullanılır.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-[1.5rem] border border-[var(--line)] bg-[var(--paper)] px-5 py-4">
              <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">
                Soru
              </p>
              <p className="mt-2 text-2xl font-semibold text-[var(--ink)]">
                {exam.questionCount}
              </p>
            </div>
            <div className="rounded-[1.5rem] border border-[var(--line)] bg-[var(--paper)] px-5 py-4">
              <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">
                Süre
              </p>
              <p className="mt-2 text-2xl font-semibold text-[var(--ink)]">
                {exam.durationMinutes} dk
              </p>
            </div>
            <div className="rounded-[1.5rem] border border-[var(--line)] bg-[var(--paper)] px-5 py-4">
              <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">
                Durum
              </p>
              <p className="mt-2 text-2xl font-semibold text-[var(--ink)]">
                {session ? session.status.toUpperCase() : "NO SESSION"}
              </p>
            </div>
          </div>
        </div>
      </div>

      <ExamRunner initialData={initialData} />
    </main>
  );
}
