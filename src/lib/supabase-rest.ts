import "server-only";

import { requireSupabaseConfig } from "@/lib/server-env";

type RestMethod = "GET" | "POST" | "PATCH" | "DELETE";

type RestOptions = {
  method?: RestMethod;
  query?: Record<string, string | number | boolean>;
  body?: unknown;
  prefer?: string;
};

function buildUrl(path: string, query?: Record<string, string | number | boolean>) {
  const { url } = requireSupabaseConfig();
  const normalized = path.replace(/^\/+/, "");
  const target = new URL(`/rest/v1/${normalized}`, url);

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      target.searchParams.set(key, String(value));
    }
  }

  return target;
}

async function parseResponse<T>(response: Response): Promise<T> {
  if (response.status === 204) {
    return null as T;
  }

  const text = await response.text();
  const payload = text ? (JSON.parse(text) as T) : (null as T);

  if (!response.ok) {
    const detail =
      typeof payload === "object" && payload && "message" in payload
        ? String((payload as { message?: string }).message)
        : response.statusText;
    throw new Error(`Supabase request failed (${response.status}): ${detail}`);
  }

  return payload;
}

export async function restRequest<T>(path: string, options: RestOptions = {}) {
  const { serviceRoleKey } = requireSupabaseConfig();
  const url = buildUrl(path, options.query);

  const response = await fetch(url, {
    method: options.method ?? "GET",
    cache: "no-store",
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      "Content-Type": "application/json",
      ...(options.prefer ? { Prefer: options.prefer } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  return parseResponse<T>(response);
}

export async function rpcRequest<T>(fn: string, body: Record<string, unknown>) {
  return restRequest<T>(`rpc/${fn}`, {
    method: "POST",
    body,
  });
}
