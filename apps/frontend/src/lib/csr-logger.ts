"use client";

export type CsrApiLogPhase = "START" | "SUCCESS" | "ERROR" | "CACHE";

export interface CsrApiLogEntry {
  scope: string;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  endpoint: string;
  phase: CsrApiLogPhase;
  durationMs?: number;
  meta?: Record<string, unknown>;
  error?: unknown;
}

function isCsrLoggingEnabled(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    if (window.localStorage.getItem("DEBUG_CSR_API") === "false") {
      return false;
    }
  } catch {
    // Ignore storage access restrictions
  }
  return true;
}

function formatTimestamp(): string {
  return new Date().toISOString();
}

/**
 * Structured client-side (CSR) API call logger for browser DevTools debugging.
 * Never logs Authorization headers or raw credentials.
 */
export function logCsrApiCall(entry: CsrApiLogEntry): void {
  if (!isCsrLoggingEnabled()) {
    return;
  }

  const method = entry.method ?? "GET";
  const durationLabel =
    typeof entry.durationMs === "number"
      ? ` (${Math.round(entry.durationMs)}ms)`
      : "";
  const prefix = `[CSR API][${entry.scope}][${entry.phase}] ${method} ${entry.endpoint}${durationLabel}`;
  const payload = {
    timestamp: formatTimestamp(),
    ...(entry.meta ?? {}),
    ...(entry.error !== undefined ? { error: entry.error } : {}),
  };

  if (entry.phase === "ERROR") {
    console.error(prefix, payload);
  } else if (entry.phase === "CACHE") {
    console.info(prefix, payload);
  } else {
    console.log(prefix, payload);
  }
}

/**
 * Wraps an async CSR API request to automatically log START, SUCCESS/ERROR, and duration.
 */
export async function withCsrApiLog<T>(params: {
  scope: string;
  method?: CsrApiLogEntry["method"];
  endpoint: string;
  meta?: Record<string, unknown>;
  summarize?: (result: T) => Record<string, unknown>;
  fn: () => Promise<T>;
}): Promise<T> {
  const startedAt =
    typeof performance !== "undefined" ? performance.now() : Date.now();

  logCsrApiCall({
    scope: params.scope,
    method: params.method,
    endpoint: params.endpoint,
    phase: "START",
    meta: params.meta,
  });

  try {
    const result = await params.fn();
    const endedAt =
      typeof performance !== "undefined" ? performance.now() : Date.now();

    logCsrApiCall({
      scope: params.scope,
      method: params.method,
      endpoint: params.endpoint,
      phase: "SUCCESS",
      durationMs: Math.max(0, endedAt - startedAt),
      meta: params.summarize ? params.summarize(result) : undefined,
    });
    return result;
  } catch (error) {
    const endedAt =
      typeof performance !== "undefined" ? performance.now() : Date.now();

    logCsrApiCall({
      scope: params.scope,
      method: params.method,
      endpoint: params.endpoint,
      phase: "ERROR",
      durationMs: Math.max(0, endedAt - startedAt),
      error,
    });
    throw error;
  }
}
