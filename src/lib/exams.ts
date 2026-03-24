import examData from "@/data/exams/dus-deneme-mart-2026.json";
import type { ExamTemplate } from "@/lib/types";

const exams = [examData as ExamTemplate];

export function getExams(): ExamTemplate[] {
  return exams;
}

export function getExamBySlug(slug: string): ExamTemplate | null {
  return exams.find((exam) => exam.slug === slug) ?? null;
}
