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

function parseBoolean(value, fallback) {
  if (!value) {
    return fallback;
  }

  if (value === "true") {
    return true;
  }

  if (value === "false") {
    return false;
  }

  throw new Error(`Invalid boolean value: ${value}`);
}

function toIso(value) {
  return new Date(value).toISOString();
}

async function main() {
  const slug = getArg("slug");
  const title = getArg("title", "Canlı DUS Denemesi");
  const startsAt = getArg("starts-at");
  const durationMinutes = Number(getArg("duration-minutes", "150"));
  const status = getArg("status", "registration");
  const resultsPublishAt = getArg("results-publish-at", "");
  const ctaTitle = getArg("cta-title", "DUSNote ile devam edin");
  const ctaDescription = getArg(
    "cta-description",
    "Soru bankası, tekrar planı ve detaylı analiz için DUSNote'u kullanın.",
  );
  const ctaUrl = getArg("cta-url", process.env.NEXT_PUBLIC_APP_CTA_URL ?? "");
  const wrongDeductionRatio = Number(getArg("wrong-deduction-ratio", "0.25"));
  const showResultsImmediately = parseBoolean(getArg("show-results-immediately", ""), true);

  if (!slug || !startsAt) {
    throw new Error("--slug and --starts-at are required.");
  }

  const templateRows = await rest("exam_templates", {
    query: {
      select: "id,slug,title",
      slug: `eq.${slug}`,
      limit: 1,
    },
  });

  const template = templateRows?.[0];

  if (!template?.id) {
    throw new Error(`Exam template not found for slug: ${slug}`);
  }

  const startDate = new Date(startsAt);
  const endDate = new Date(startDate.getTime() + durationMinutes * 60_000);

  const rows = await rest("exam_sessions", {
    method: "POST",
    query: {
      select:
        "id,title,status,starts_at,ends_at,results_publish_at,wrong_deduction_ratio,cta_url",
    },
    body: [
      {
        template_id: template.id,
        title,
        status,
        starts_at: toIso(startDate),
        ends_at: toIso(endDate),
        results_publish_at: resultsPublishAt ? toIso(resultsPublishAt) : null,
        show_results_immediately: showResultsImmediately,
        wrong_deduction_ratio: wrongDeductionRatio,
        cta_title: ctaTitle,
        cta_description: ctaDescription,
        cta_url: ctaUrl || null,
      },
    ],
    prefer: "return=representation",
  });

  console.log("Session created:");
  console.log(JSON.stringify(rows?.[0] ?? null, null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
