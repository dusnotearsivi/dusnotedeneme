create extension if not exists pgcrypto;

create table if not exists exam_templates (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  subtitle text,
  description text,
  duration_minutes integer not null,
  question_count integer not null,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists exam_questions (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references exam_templates(id) on delete cascade,
  question_key text not null,
  position integer not null,
  section_id text not null,
  subject_title text not null,
  prompt text not null,
  options jsonb not null,
  correct_option text not null,
  explanation text,
  created_at timestamptz not null default now(),
  unique (template_id, question_key),
  unique (template_id, position)
);

create table if not exists exam_sessions (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references exam_templates(id) on delete cascade,
  title text not null,
  access_code text unique,
  status text not null check (status in ('draft', 'registration', 'live', 'finished')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  results_publish_at timestamptz,
  show_results_immediately boolean not null default true,
  correct_point_value numeric(8,2) not null default 1,
  wrong_deduction_ratio numeric(8,2) not null default 0.25,
  cta_title text,
  cta_description text,
  cta_url text,
  created_at timestamptz not null default now()
);

create table if not exists exam_participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references exam_sessions(id) on delete cascade,
  attempt_token uuid not null default gen_random_uuid() unique,
  full_name text not null,
  email text not null,
  school text,
  status text not null default 'registered' check (status in ('registered', 'started', 'submitted')),
  started_at timestamptz,
  submitted_at timestamptz,
  elapsed_seconds integer,
  score integer not null default 0,
  net_score numeric(8,2) not null default 0,
  percentage numeric(6,2) not null default 0,
  correct_count integer not null default 0,
  wrong_count integer not null default 0,
  blank_count integer not null default 0,
  ranking integer,
  created_at timestamptz not null default now(),
  unique (session_id, email)
);

create table if not exists exam_answers (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references exam_participants(id) on delete cascade,
  question_id uuid not null references exam_questions(id) on delete cascade,
  selected_option text,
  is_correct boolean,
  answered_at timestamptz not null default now(),
  unique (participant_id, question_id)
);

create index if not exists exam_questions_template_position_idx
  on exam_questions (template_id, position);

create index if not exists exam_sessions_template_idx
  on exam_sessions (template_id, starts_at desc);

create index if not exists exam_participants_session_idx
  on exam_participants (session_id, ranking asc, net_score desc, elapsed_seconds asc);

create index if not exists exam_answers_participant_idx
  on exam_answers (participant_id);

alter table exam_templates enable row level security;
alter table exam_questions enable row level security;
alter table exam_sessions enable row level security;
alter table exam_participants enable row level security;
alter table exam_answers enable row level security;

create or replace function refresh_exam_rankings(target_session_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  with ranked as (
    select
      id,
      row_number() over (
        order by
          net_score desc,
          score desc,
          elapsed_seconds asc nulls last,
          submitted_at asc nulls last,
          created_at asc
      ) as next_rank
    from exam_participants
    where session_id = target_session_id
      and status = 'submitted'
  )
  update exam_participants as participants
  set ranking = ranked.next_rank
  from ranked
  where participants.id = ranked.id;
$$;

comment on table exam_templates is
  'PDF veya editör kaynaklı deneme şablonları';

comment on table exam_sessions is
  'Gerçek zamanlı yayınlanan tekil sınav oturumları';

comment on table exam_participants is
  'Oturuma katılan öğrenciler ve final skorları';

comment on table exam_answers is
  'Öğrencinin cevapları. Sınav sırasında upsert ile sürekli güncellenir.';
