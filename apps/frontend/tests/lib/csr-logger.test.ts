import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { logCsrApiCall, withCsrApiLog } from "@/lib/csr-logger";

describe("csr-logger utility", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs START, SUCCESS, CACHE, and ERROR phases with structured payload", () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    logCsrApiCall({
      scope: "QuestionDetailPage",
      method: "GET",
      endpoint: "/media/question/q-1",
      phase: "START",
    });
    logCsrApiCall({
      scope: "QuestionDetailPage",
      method: "GET",
      endpoint: "/media/question/q-1",
      phase: "CACHE",
      meta: { count: 1 },
    });
    logCsrApiCall({
      scope: "QuestionDetailPage",
      method: "GET",
      endpoint: "/media/question/q-1",
      phase: "ERROR",
      error: new Error("boom"),
    });

    expect(logSpy).toHaveBeenCalledWith(
      expect.stringContaining("[CSR API][QuestionDetailPage][START] GET /media/question/q-1"),
      expect.objectContaining({ timestamp: expect.any(String) })
    );
    expect(infoSpy).toHaveBeenCalledWith(
      expect.stringContaining("[CSR API][QuestionDetailPage][CACHE] GET /media/question/q-1"),
      expect.objectContaining({ count: 1 })
    );
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("[CSR API][QuestionDetailPage][ERROR] GET /media/question/q-1"),
      expect.objectContaining({ error: expect.any(Error) })
    );
  });

  it("respects localStorage DEBUG_CSR_API=false mute flag", () => {
    localStorage.setItem("DEBUG_CSR_API", "false");
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    logCsrApiCall({
      scope: "QuestionDetailPage",
      endpoint: "/questions/Q-00001",
      phase: "START",
    });

    expect(logSpy).not.toHaveBeenCalled();
  });

  it("withCsrApiLog logs START and SUCCESS with summarized data and returns original result", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const res = await withCsrApiLog({
      scope: "QuestionDetailPage",
      endpoint: "/media/question/q-1",
      fn: async () => [{ id: "m-1" }],
      summarize: (items) => ({ count: items.length }),
    });

    expect(res).toEqual([{ id: "m-1" }]);
    expect(logSpy).toHaveBeenCalledTimes(2);
    expect(logSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("[CSR API][QuestionDetailPage][SUCCESS] GET /media/question/q-1"),
      expect.objectContaining({ count: 1 })
    );
  });
});
