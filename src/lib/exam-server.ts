import "server-only";

import { getExamBySlug as getLocalExamBySlug } from "@/lib/exams";
import { isSupabaseConfigured } from "@/lib/server-env";
import { restRequest, rpcRequest } from "@/lib/supabase-rest";
import type {
  AttemptState,
  ExamPageData,
  ExamTemplate,
  LeaderboardEntry,
  OptionKey,
  PublicExamSession,
} from "@/lib/types";

type TemplateRow = {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  duration_minutes: number;
  question_count: number;
};

type QuestionRow = {
  id: string;
  question_key: string;
  position: number;
  section_id: string;
  subject_title: string;
  prompt: string;
  options: Array<{ key: OptionKey; text: string }>;
  correct_option: OptionKey;
  explanation: string | null;
};

type SessionRow = {
  id: string;
  template_id: string;
  title: string;
  status: "draft" | "registration" | "live" | "finished";
  starts_at: string;
  ends_at: string;
  results_publish_at: string | null;
  show_results_immediately: boolean | null;
  correct_point_value: number | null;
  wrong_deduction_ratio: number | null;
  cta_title: string | null;
  cta_description: string | null;
  cta_url: string | null;
};

type ParticipantRow = {
  id: string;
  session_id: string;
  attempt_token: string;
  full_name: string;
  email: string;
  school: string | null;
  status: "registered" | "started" | "submitted";
  started_at: string | null;
  submitted_at: string | null;
  elapsed_seconds: number | null;
  score: number | null;
  net_score: number | null;
  percentage: number | null;
  correct_count: number | null;
  wrong_count: number | null;
  blank_count: number | null;
  ranking: number | null;
};

type AnswerRow = {
  selected_option: OptionKey;
  question_id: string;
};

function nowIso() {
  return new Date().toISOString();
}

function mapTemplate(template: TemplateRow, questions: QuestionRow[]): ExamTemplate {
  return {
    id: template.id,
    slug: template.slug,
    title: template.title,
    subtitle: template.subtitle ?? "",
    description: template.description ?? "",
    durationMinutes: template.duration_minutes,
    questionCount: template.question_count,
    source: {
      fileName: "supabase",
      pageCount: 0,
    },
    sections: buildGroups(questions.map((question) => ({ id: question.section_id, title: sectionTitle(question.section_id) }))),
    subjects: buildGroups(questions.map((question) => ({ id: question.subject_title, title: question.subject_title }))),
    questions: questions.map((question) => ({
      id: question.question_key,
      number: question.position,
      section: question.section_id,
      subject: question.subject_title,
      prompt: question.prompt,
      options: question.options,
      correctOption: question.correct_option,
      explanation: question.explanation ?? "",
    })),
  };
}

function buildGroups(entries: Array<{ id: string; title: string }>) {
  const map = new Map<string, { id: string; title: string; questionCount: number }>();

  for (const entry of entries) {
    const current = map.get(entry.id) ?? { ...entry, questionCount: 0 };
    current.questionCount += 1;
    map.set(entry.id, current);
  }

  return Array.from(map.values());
}

function sectionTitle(sectionId: string) {
  return sectionId === "temel-bilimler" ? "Temel Bilimler" : "Klinik Bilimler";
}

function mapSession(session: SessionRow): PublicExamSession {
  return {
    id: session.id,
    title: session.title,
    status: session.status,
    startsAt: session.starts_at,
    endsAt: session.ends_at,
    resultsPublishAt: session.results_publish_at,
    showResultsImmediately: session.show_results_immediately ?? true,
    correctPointValue: Number(session.correct_point_value ?? 1),
    wrongDeductionRatio: Number(session.wrong_deduction_ratio ?? 0.25),
    ctaTitle: session.cta_title,
    ctaDescription: session.cta_description,
    ctaUrl: session.cta_url,
  };
}

function mapParticipant(participant: ParticipantRow) {
  return {
    fullName: participant.full_name,
    email: participant.email,
    school: participant.school,
    status: participant.status,
    startedAt: participant.started_at,
    submittedAt: participant.submitted_at,
    elapsedSeconds: participant.elapsed_seconds,
    score: Number(participant.score ?? 0),
    netScore: Number(participant.net_score ?? 0),
    percentage: Number(participant.percentage ?? 0),
    correctCount: Number(participant.correct_count ?? 0),
    wrongCount: Number(participant.wrong_count ?? 0),
    blankCount: Number(participant.blank_count ?? 0),
    ranking: participant.ranking,
  };
}

function isSessionJoinable(session: SessionRow) {
  const now = Date.now();
  return new Date(session.ends_at).getTime() > now && session.status !== "draft" && session.status !== "finished";
}

function pickPrimarySession(sessions: SessionRow[]) {
  if (!sessions.length) {
    return null;
  }

  const now = Date.now();
  const live = sessions.find((session) => {
    const startsAt = new Date(session.starts_at).getTime();
    const endsAt = new Date(session.ends_at).getTime();
    return startsAt <= now && endsAt > now && session.status === "live";
  });

  if (live) {
    return live;
  }

  const upcoming = sessions
    .filter((session) => new Date(session.ends_at).getTime() > now && session.status !== "finished")
    .sort((left, right) => new Date(left.starts_at).getTime() - new Date(right.starts_at).getTime())[0];

  if (upcoming) {
    return upcoming;
  }

  return sessions.sort((left, right) => new Date(right.starts_at).getTime() - new Date(left.starts_at).getTime())[0];
}

async function fetchTemplateBySlug(slug: string) {
  const rows = await restRequest<TemplateRow[]>("exam_templates", {
    query: {
      select: "id,slug,title,subtitle,description,duration_minutes,question_count",
      slug: `eq.${slug}`,
      published: "eq.true",
      limit: 1,
    },
  });

  return rows[0] ?? null;
}

async function fetchQuestionsForTemplate(templateId: string) {
  return restRequest<QuestionRow[]>("exam_questions", {
    query: {
      select:
        "id,question_key,position,section_id,subject_title,prompt,options,correct_option,explanation",
      template_id: `eq.${templateId}`,
      order: "position.asc",
    },
  });
}

async function fetchSessionsForTemplate(templateId: string) {
  return restRequest<SessionRow[]>("exam_sessions", {
    query: {
      select:
        "id,template_id,title,status,starts_at,ends_at,results_publish_at,show_results_immediately,correct_point_value,wrong_deduction_ratio,cta_title,cta_description,cta_url",
      template_id: `eq.${templateId}`,
      order: "starts_at.desc",
      limit: 12,
    },
  });
}

async function fetchParticipantByToken(token: string) {
  const rows = await restRequest<ParticipantRow[]>("exam_participants", {
    query: {
      select:
        "id,session_id,attempt_token,full_name,email,school,status,started_at,submitted_at,elapsed_seconds,score,net_score,percentage,correct_count,wrong_count,blank_count,ranking",
      attempt_token: `eq.${token}`,
      limit: 1,
    },
  });

  return rows[0] ?? null;
}

async function fetchSessionById(sessionId: string) {
  const rows = await restRequest<SessionRow[]>("exam_sessions", {
    query: {
      select:
        "id,template_id,title,status,starts_at,ends_at,results_publish_at,show_results_immediately,correct_point_value,wrong_deduction_ratio,cta_title,cta_description,cta_url",
      id: `eq.${sessionId}`,
      limit: 1,
    },
  });

  return rows[0] ?? null;
}

async function fetchTemplateById(templateId: string) {
  const rows = await restRequest<TemplateRow[]>("exam_templates", {
    query: {
      select: "id,slug,title,subtitle,description,duration_minutes,question_count",
      id: `eq.${templateId}`,
      limit: 1,
    },
  });

  return rows[0] ?? null;
}

async function fetchAnswersForParticipant(participantId: string) {
  return restRequest<AnswerRow[]>("exam_answers", {
    query: {
      select: "selected_option,question_id",
      participant_id: `eq.${participantId}`,
    },
  });
}

async function fetchLeaderboard(sessionId: string) {
  const rows = await restRequest<
    Array<{
      full_name: string;
      score: number | null;
      net_score: number | null;
      percentage: number | null;
      ranking: number | null;
      elapsed_seconds: number | null;
    }>
  >("exam_participants", {
    query: {
      select: "full_name,score,net_score,percentage,ranking,elapsed_seconds",
      session_id: `eq.${sessionId}`,
      status: "eq.submitted",
      order: "ranking.asc",
      limit: 20,
    },
  });

  return rows.map<LeaderboardEntry>((entry) => ({
    fullName: entry.full_name,
    score: Number(entry.score ?? 0),
    netScore: Number(entry.net_score ?? 0),
    percentage: Number(entry.percentage ?? 0),
    ranking: entry.ranking,
    elapsedSeconds: entry.elapsed_seconds,
  }));
}

async function buildAttemptState(participant: ParticipantRow): Promise<AttemptState> {
  const session = await fetchSessionById(participant.session_id);

  if (!session) {
    throw new Error("Associated session could not be found.");
  }

  const template = await fetchTemplateById(session.template_id);

  if (!template) {
    throw new Error("Associated exam template could not be found.");
  }

  const [questions, answers, leaderboard] = await Promise.all([
    fetchQuestionsForTemplate(template.id),
    fetchAnswersForParticipant(participant.id),
    fetchLeaderboard(session.id),
  ]);

  const questionKeyById = new Map(questions.map((question) => [question.id, question.question_key]));
  const answerMap: Record<string, OptionKey> = {};

  for (const answer of answers) {
    const questionKey = questionKeyById.get(answer.question_id);
    if (questionKey && answer.selected_option) {
      answerMap[questionKey] = answer.selected_option;
    }
  }

  const mappedSession = mapSession(session);
  const resultsVisible =
    mappedSession.showResultsImmediately ||
    (mappedSession.resultsPublishAt ? new Date(mappedSession.resultsPublishAt).getTime() <= Date.now() : false) ||
    mappedSession.status === "finished";

  return {
    participantToken: participant.attempt_token,
    participant: mapParticipant(participant),
    session: mappedSession,
    exam: {
      id: template.id,
      slug: template.slug,
      title: template.title,
      subtitle: template.subtitle ?? "",
      description: template.description ?? "",
      durationMinutes: template.duration_minutes,
      questionCount: template.question_count,
    },
    answers: answerMap,
    serverNow: nowIso(),
    resultsVisible,
    leaderboard: resultsVisible ? leaderboard : [],
  };
}

async function updateParticipant(participantId: string, patch: Record<string, unknown>) {
  const rows = await restRequest<ParticipantRow[]>("exam_participants", {
    method: "PATCH",
    query: {
      id: `eq.${participantId}`,
      select:
        "id,session_id,attempt_token,full_name,email,school,status,started_at,submitted_at,elapsed_seconds,score,net_score,percentage,correct_count,wrong_count,blank_count,ranking",
    },
    body: patch,
    prefer: "return=representation",
  });

  return rows[0] ?? null;
}

async function fetchParticipantBySessionAndEmail(sessionId: string, email: string) {
  const rows = await restRequest<ParticipantRow[]>("exam_participants", {
    query: {
      select:
        "id,session_id,attempt_token,full_name,email,school,status,started_at,submitted_at,elapsed_seconds,score,net_score,percentage,correct_count,wrong_count,blank_count,ranking",
      session_id: `eq.${sessionId}`,
      email: `eq.${email.toLowerCase()}`,
      limit: 1,
    },
  });

  return rows[0] ?? null;
}

async function insertParticipant(body: Record<string, unknown>) {
  const rows = await restRequest<ParticipantRow[]>("exam_participants", {
    method: "POST",
    query: {
      select:
        "id,session_id,attempt_token,full_name,email,school,status,started_at,submitted_at,elapsed_seconds,score,net_score,percentage,correct_count,wrong_count,blank_count,ranking",
    },
    body,
    prefer: "return=representation",
  });

  return rows[0] ?? null;
}

async function upsertAnswer(participantId: string, questionId: string, selectedOption: OptionKey | null, isCorrect: boolean | null) {
  await restRequest<AnswerRow[]>("exam_answers", {
    method: "POST",
    query: {
      on_conflict: "participant_id,question_id",
      select: "question_id,selected_option",
    },
    body: [
      {
        participant_id: participantId,
        question_id: questionId,
        selected_option: selectedOption,
        is_correct: isCorrect,
        answered_at: nowIso(),
      },
    ],
    prefer: "resolution=merge-duplicates,return=representation",
  });
}

export async function getExamPageData(slug: string): Promise<ExamPageData | null> {
  if (!isSupabaseConfigured()) {
    const localExam = getLocalExamBySlug(slug);
    if (!localExam) {
      return null;
    }

    return {
      exam: localExam,
      session: {
        id: "preview-session",
        title: "Preview Oturumu",
        status: "live",
        startsAt: nowIso(),
        endsAt: new Date(Date.now() + localExam.durationMinutes * 60_000).toISOString(),
        resultsPublishAt: null,
        showResultsImmediately: true,
        correctPointValue: 1,
        wrongDeductionRatio: 0.25,
        ctaTitle: "DUSNote'a Geç",
        ctaDescription: "Daha fazla soru ve analiz için uygulamayı kullanın.",
        ctaUrl: process.env.NEXT_PUBLIC_APP_CTA_URL ?? null,
      },
      serverNow: nowIso(),
      mode: "preview",
    };
  }

  const template = await fetchTemplateBySlug(slug);
  if (!template) {
    return null;
  }

  const [questions, sessions] = await Promise.all([
    fetchQuestionsForTemplate(template.id),
    fetchSessionsForTemplate(template.id),
  ]);

  return {
    exam: mapTemplate(template, questions),
    session: pickPrimarySession(sessions) ? mapSession(pickPrimarySession(sessions) as SessionRow) : null,
    serverNow: nowIso(),
    mode: "live",
  };
}

export async function joinExamSession(
  slug: string,
  participant: {
    fullName: string;
    email: string;
    school?: string | null;
  },
) {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase is not configured.");
  }

  const template = await fetchTemplateBySlug(slug);
  if (!template) {
    throw new Error("Exam template was not found.");
  }

  const sessions = await fetchSessionsForTemplate(template.id);
  const session = pickPrimarySession(sessions);

  if (!session || !isSessionJoinable(session)) {
    throw new Error("Joinable exam session was not found.");
  }

  const normalizedEmail = participant.email.trim().toLowerCase();
  const now = Date.now();
  const hasStarted = now >= new Date(session.starts_at).getTime();

  let row = await fetchParticipantBySessionAndEmail(session.id, normalizedEmail);

  if (row) {
    row = await updateParticipant(row.id, {
      full_name: participant.fullName.trim(),
      school: participant.school?.trim() || null,
    });
  } else {
    row = await insertParticipant({
      session_id: session.id,
      full_name: participant.fullName.trim(),
      email: normalizedEmail,
      school: participant.school?.trim() || null,
      status: hasStarted ? "started" : "registered",
      started_at: hasStarted ? nowIso() : null,
    });
  }

  if (!row) {
    throw new Error("Participant could not be created.");
  }

  return buildAttemptState(row);
}

export async function getAttemptState(token: string) {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase is not configured.");
  }

  const participant = await fetchParticipantByToken(token);
  if (!participant) {
    return null;
  }

  return buildAttemptState(participant);
}

export async function startAttempt(token: string) {
  const participant = await fetchParticipantByToken(token);
  if (!participant) {
    throw new Error("Attempt was not found.");
  }

  const session = await fetchSessionById(participant.session_id);
  if (!session) {
    throw new Error("Session was not found.");
  }

  const now = Date.now();
  if (now >= new Date(session.ends_at).getTime()) {
    throw new Error("Exam session has already ended.");
  }

  if (now < new Date(session.starts_at).getTime()) {
    return buildAttemptState(participant);
  }

  const updated =
    participant.status === "registered"
      ? await updateParticipant(participant.id, {
          status: "started",
          started_at: participant.started_at ?? nowIso(),
        })
      : participant;

  if (!updated) {
    throw new Error("Attempt could not be updated.");
  }

  return buildAttemptState(updated);
}

export async function saveAttemptAnswer(token: string, questionKey: string, selectedOption: OptionKey | null) {
  const participant = await fetchParticipantByToken(token);
  if (!participant) {
    throw new Error("Attempt was not found.");
  }

  if (participant.status === "submitted") {
    throw new Error("Attempt is already submitted.");
  }

  const session = await fetchSessionById(participant.session_id);
  if (!session) {
    throw new Error("Session was not found.");
  }

  const now = Date.now();
  if (now >= new Date(session.ends_at).getTime()) {
    throw new Error("Exam session has already ended.");
  }

  const questions = await fetchQuestionsForTemplate(session.template_id);
  const question = questions.find((entry) => entry.question_key === questionKey);

  if (!question) {
    throw new Error("Question was not found.");
  }

  if (participant.status === "registered" && now >= new Date(session.starts_at).getTime()) {
    await updateParticipant(participant.id, {
      status: "started",
      started_at: participant.started_at ?? nowIso(),
    });
  }

  await upsertAnswer(
    participant.id,
    question.id,
    selectedOption,
    selectedOption ? selectedOption === question.correct_option : null,
  );

  return {
    savedAt: nowIso(),
    serverNow: nowIso(),
  };
}

export async function submitAttempt(token: string) {
  const participant = await fetchParticipantByToken(token);
  if (!participant) {
    throw new Error("Attempt was not found.");
  }

  if (participant.status === "submitted") {
    return buildAttemptState(participant);
  }

  const session = await fetchSessionById(participant.session_id);
  if (!session) {
    throw new Error("Session was not found.");
  }

  const [template, questions, answers] = await Promise.all([
    fetchTemplateById(session.template_id),
    fetchQuestionsForTemplate(session.template_id),
    fetchAnswersForParticipant(participant.id),
  ]);

  if (!template) {
    throw new Error("Exam template was not found.");
  }

  const answersByQuestionId = new Map(answers.map((answer) => [answer.question_id, answer.selected_option]));

  let correctCount = 0;
  let wrongCount = 0;
  let blankCount = 0;

  for (const question of questions) {
    const answer = answersByQuestionId.get(question.id);

    if (!answer) {
      blankCount += 1;
      continue;
    }

    if (answer === question.correct_option) {
      correctCount += 1;
    } else {
      wrongCount += 1;
    }
  }

  const score = correctCount;
  const netScore =
    correctCount * Number(session.correct_point_value ?? 1) -
    wrongCount * Number(session.wrong_deduction_ratio ?? 0.25);
  const percentage = template.question_count > 0 ? (correctCount / template.question_count) * 100 : 0;

  const startedAt = participant.started_at ? new Date(participant.started_at).getTime() : Date.now();
  const effectiveNow = Math.min(Date.now(), new Date(session.ends_at).getTime());
  const elapsedSeconds = Math.max(0, Math.floor((effectiveNow - startedAt) / 1000));

  const updated = await updateParticipant(participant.id, {
    status: "submitted",
    submitted_at: nowIso(),
    elapsed_seconds: elapsedSeconds,
    score,
    net_score: Number(netScore.toFixed(2)),
    percentage: Number(percentage.toFixed(2)),
    correct_count: correctCount,
    wrong_count: wrongCount,
    blank_count: blankCount,
  });

  if (!updated) {
    throw new Error("Attempt could not be submitted.");
  }

  await rpcRequest("refresh_exam_rankings", {
    target_session_id: session.id,
  });

  const refreshed = await fetchParticipantByToken(token);
  if (!refreshed) {
    throw new Error("Attempt could not be refreshed.");
  }

  return buildAttemptState(refreshed);
}
