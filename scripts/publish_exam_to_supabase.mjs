import fs from "node:fs/promises";
import path from "node:path";

import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;

loadEnvConfig(process.cwd());

function requireEnv(name) {
  const value = process.env[name];

  if (!value) {
    throw new Error(`${name} is required.`);
  }

  return value;
}

async function rest(pathname, { method = "GET", query, body, prefer } = {}) {
  const baseUrl = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
  const serviceRoleKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
  const url = new URL(`/rest/v1/${pathname.replace(/^\/+/, "")}`, baseUrl);

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, String(value));
    }
  }

  const response = await fetch(url, {
    method,
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (response.status === 204) {
    return null;
  }

  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;

  if (!response.ok) {
    throw new Error(
      `Supabase request failed (${response.status}): ${payload?.message ?? response.statusText}`,
    );
  }

  return payload;
}

function getArg(name, fallback = "") {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] ?? fallback : fallback;
}

const input = getArg("input", "src/data/exams/dus-deneme-mart-2026.json");

async function main() {
  const inputPath = path.resolve(process.cwd(), input);
  const content = JSON.parse(await fs.readFile(inputPath, "utf8"));

  const templateRows = await rest("exam_templates", {
    method: "POST",
    query: {
      on_conflict: "slug",
      select: "id,slug",
    },
    body: [
      {
        slug: content.slug,
        title: content.title,
        subtitle: content.subtitle,
        description: content.description,
        duration_minutes: content.durationMinutes,
        question_count: content.questionCount,
        published: true,
      },
    ],
    prefer: "resolution=merge-duplicates,return=representation",
  });

  const template = templateRows?.[0];

  if (!template?.id) {
    throw new Error("Template could not be created.");
  }

  await rest("exam_questions", {
    method: "DELETE",
    query: {
      template_id: `eq.${template.id}`,
    },
  });

  const questions = content.questions.map((question) => ({
    template_id: template.id,
    question_key: question.id,
    position: question.number,
    section_id: question.section,
    subject_title: question.subject,
    prompt: question.prompt,
    options: question.options,
    correct_option: question.correctOption,
    explanation: question.explanation,
  }));

  await rest("exam_questions", {
    method: "POST",
    body: questions,
    prefer: "return=minimal",
  });

  console.log(`Exam published: ${content.slug} (${questions.length} questions)`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
