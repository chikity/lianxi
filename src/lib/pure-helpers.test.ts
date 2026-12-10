import { describe, expect, it } from "vitest";

import { AuthError, isAuthError } from "@/lib/auth";
import { utcDayKey } from "@/lib/dailies";
import { startOfTodayUtc } from "@/lib/quiz/mastery";

describe("startOfTodayUtc", () => {
  it("floors an afternoon timestamp to UTC midnight", () => {
    const input = new Date(Date.UTC(2026, 11, 10, 15, 45, 30, 123));
    const start = startOfTodayUtc(input);

    expect(start.toISOString()).toBe("2026-12-10T00:00:00.000Z");
    expect(start.getUTCHours()).toBe(0);
    expect(input.toISOString()).toBe("2026-12-10T15:45:30.123Z");
  });

  it("floors a near-midnight timestamp to the same UTC day", () => {
    const input = new Date(Date.UTC(2026, 11, 10, 23, 59, 59, 999));
    expect(startOfTodayUtc(input).toISOString()).toBe(
      "2026-12-10T00:00:00.000Z",
    );
  });

  it("handles a month boundary", () => {
    const input = new Date(Date.UTC(2027, 0, 1, 0, 0, 0, 1));
    expect(startOfTodayUtc(input).toISOString()).toBe(
      "2027-01-01T00:00:00.000Z",
    );
  });
});

describe("utcDayKey", () => {
  it("formats a normal UTC day as YYYY-MM-DD", () => {
    expect(utcDayKey(new Date(Date.UTC(2026, 11, 10, 15, 45, 30, 123)))).toBe(
      "2026-12-10",
    );
  });

  it("zero-pads single-digit months and days", () => {
    expect(utcDayKey(new Date(Date.UTC(2026, 0, 5, 0, 0, 0, 0)))).toBe(
      "2026-01-05",
    );
  });

  it("normalizes offset timestamps to their UTC day", () => {
    expect(utcDayKey(new Date("2026-03-04T01:00:00+09:00"))).toBe(
      "2026-03-03",
    );
  });
});

describe("isAuthError", () => {
  it("recognizes an AuthError instance", () => {
    expect(isAuthError(new AuthError())).toBe(true);
    expect(isAuthError(new AuthError("Expired"))).toBe(true);
  });

  it("rejects ordinary errors", () => {
    expect(isAuthError(new Error("boom"))).toBe(false);
    expect(isAuthError(new TypeError("bad"))).toBe(false);
  });

  it("rejects lookalike objects and non-errors", () => {
    expect(
      isAuthError({ name: "AuthError", code: "UNAUTHORIZED" }),
    ).toBe(false);
    expect(isAuthError(null)).toBe(false);
    expect(isAuthError("AuthError")).toBe(false);
  });
});
