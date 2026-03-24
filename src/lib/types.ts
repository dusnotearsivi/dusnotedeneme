export type OptionKey = "A" | "B" | "C" | "D" | "E";

export type ExamOption = {
  key: OptionKey;
  text: string;
};

export type ExamQuestion = {
  id: string;
  number: number;
  section: string;
  subject: string;
  prompt: string;
  options: ExamOption[];
  correctOption: OptionKey;
  explanation: string;
};

export type ExamGroup = {
  id: string;
  title: string;
  questionCount: number;
};

export type SessionStatus = "draft" | "registration" | "live" | "finished";

export type ParticipantStatus = "registered" | "started" | "submitted";

export type ExamTemplate = {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  durationMinutes: number;
  questionCount: number;
  source: {
    fileName: string;
    pageCount: number;
  };
  sections: ExamGroup[];
  subjects: ExamGroup[];
  questions: ExamQuestion[];
};

export type PublicExamSession = {
  id: string;
  title: string;
  status: SessionStatus;
  startsAt: string;
  endsAt: string;
  resultsPublishAt: string | null;
  showResultsImmediately: boolean;
  correctPointValue: number;
  wrongDeductionRatio: number;
  ctaTitle: string | null;
  ctaDescription: string | null;
  ctaUrl: string | null;
};

export type ExamPageData = {
  exam: ExamTemplate;
  session: PublicExamSession | null;
  serverNow: string;
  mode: "preview" | "live";
};

export type LeaderboardEntry = {
  fullName: string;
  score: number;
  netScore: number;
  percentage: number;
  ranking: number | null;
  elapsedSeconds: number | null;
};

export type AttemptParticipant = {
  fullName: string;
  email: string;
  school: string | null;
  status: ParticipantStatus;
  startedAt: string | null;
  submittedAt: string | null;
  elapsedSeconds: number | null;
  score: number;
  netScore: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  ranking: number | null;
};

export type AttemptState = {
  participantToken: string;
  participant: AttemptParticipant;
  session: PublicExamSession;
  exam: Pick<ExamTemplate, "id" | "slug" | "title" | "subtitle" | "description" | "durationMinutes" | "questionCount">;
  answers: Record<string, OptionKey>;
  serverNow: string;
  resultsVisible: boolean;
  leaderboard: LeaderboardEntry[];
};
