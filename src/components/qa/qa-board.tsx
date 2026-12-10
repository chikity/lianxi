"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import {
  friendlyError,
  getJson,
  isUnauthorized,
  postJson,
} from "@/components/api";

type QaStatus = "pass" | "fail" | "concern";

type QaCase = {
  id: number;
  section: string;
  title: string;
  expected: string;
  builtin: boolean;
  automated: boolean;
  status: QaStatus | null;
  notes: string;
};

type AutomatedSummary = {
  total: number;
  bySpec: { spec: string; count: number }[];
};

type QaResponse = { cases: QaCase[]; automated: AutomatedSummary };

const STATUS_ORDER: readonly QaStatus[] = ["pass", "fail", "concern"];

const STATUS_META: Record<QaStatus, { icon: string; label: string; active: string }> = {
  pass: {
    icon: "✅",
    label: "Pass",
    active: "border-emerald-600 bg-emerald-50",
  },
  fail: {
    icon: "❌",
    label: "Fail",
    active: "border-red-600 bg-red-50",
  },
  concern: {
    icon: "⚠️",
    label: "Concern",
    active: "border-amber-600 bg-amber-50",
  },
};

function fallbackCopy(text: string) {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  document.body.removeChild(textarea);
  if (!copied) throw new Error("Copy failed — try the download instead.");
}

export function QaBoard() {
  const router = useRouter();
  const [cases, setCases] = useState<QaCase[]>([]);
  const [automated, setAutomated] = useState<AutomatedSummary>({
    total: 0,
    bySpec: [],
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newSection, setNewSection] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newExpected, setNewExpected] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await getJson<QaResponse>("/api/qa");
      setCases(data.cases);
      setAutomated(data.automated ?? { total: 0, bySpec: [] });
      setLoadError(null);
    } catch (error) {
      if (isUnauthorized(error)) {
        router.replace("/login");
        return;
      }
      setLoadError(friendlyError(error));
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  const reviewed = cases.filter((item) => item.status !== null).length;
  const failures = cases.filter((item) => item.status === "fail").length;
  const concerns = cases.filter((item) => item.status === "concern").length;

  const groups: { section: string; items: QaCase[] }[] = [];
  for (const item of cases) {
    const last = groups[groups.length - 1];
    if (last && last.section === item.section) {
      last.items.push(item);
    } else {
      groups.push({ section: item.section, items: [item] });
    }
  }

  function patchCase(id: number, patch: Partial<QaCase>) {
    setCases((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }

  async function saveResult(
    item: QaCase,
    status: QaStatus | null,
    notes: string,
  ) {
    try {
      await postJson("/api/qa/results", { caseId: item.id, status, notes });
    } catch (error) {
      if (isUnauthorized(error)) {
        router.replace("/login");
        return;
      }
      setActionError(friendlyError(error));
      void load();
    }
  }

  function toggleStatus(item: QaCase, status: QaStatus) {
    const nextStatus = item.status === status ? null : status;
    const nextNotes = nextStatus === null ? "" : item.notes;
    patchCase(item.id, { status: nextStatus, notes: nextNotes });
    void saveResult(item, nextStatus, nextNotes);
  }

  function changeNotes(item: QaCase, notes: string) {
    patchCase(item.id, { notes });
  }

  function saveNotes(item: QaCase) {
    // Results only exist with a verdict; notes typed before a verdict are kept
    // locally and saved when a status is chosen.
    if (item.status === null) return;
    void saveResult(item, item.status, item.notes);
  }

  async function addCase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAdding(true);
    setActionError(null);

    try {
      await postJson("/api/qa/cases", {
        section: newSection.trim() || undefined,
        title: newTitle.trim(),
        expected: newExpected.trim(),
      });
      setNewTitle("");
      setNewExpected("");
      await load();
    } catch (error) {
      if (isUnauthorized(error)) {
        router.replace("/login");
        return;
      }
      setActionError(friendlyError(error));
    } finally {
      setAdding(false);
    }
  }

  async function deleteCase(item: QaCase) {
    if (!window.confirm(`Delete "${item.title}"?`)) return;
    setActionError(null);

    try {
      const response = await fetch(`/api/qa/cases/${item.id}`, {
        method: "DELETE",
        headers: { Accept: "application/json" },
      });

      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        const message =
          typeof body === "object" &&
          body !== null &&
          "error" in body &&
          typeof body.error === "string"
            ? body.error
            : "Could not delete this case.";
        throw new Error(message);
      }

      setCases((current) => current.filter((entry) => entry.id !== item.id));
    } catch (error) {
      setActionError(friendlyError(error));
    }
  }

  async function copyMarkdown() {
    setActionError(null);

    try {
      const response = await fetch("/api/qa/export", {
        headers: { Accept: "text/markdown" },
      });

      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) throw new Error("Could not export the QA log.");

      const text = await response.text();
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        fallbackCopy(text);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      setActionError(friendlyError(error));
    }
  }

  return (
    <main className="qa-board mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">
            Manual QA
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            {reviewed} / {cases.length} reviewed · {failures} failures ·{" "}
            {concerns} concerns
          </p>
        </div>
        <button
          type="button"
          onClick={() => void copyMarkdown()}
          className="rounded-lg border border-stone-400 bg-white px-3 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50"
        >
          {copied ? "Copied!" : "Copy markdown"}
        </button>
      </header>

      {actionError ? (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {actionError}
        </p>
      ) : null}

      {loading ? (
        <p className="mt-8 text-sm text-stone-500">Loading cases…</p>
      ) : loadError ? (
        <div className="mt-8 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800">
          <p>{loadError}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-3 rounded-md border border-red-400 px-3 py-1.5 font-semibold"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-8">
          {groups.map((group) => (
            <section key={group.section}>
              <h2 className="text-sm font-bold uppercase tracking-wide text-stone-500">
                {group.section}
              </h2>
              <div className="mt-2 space-y-3">
                {group.items.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-lg border border-stone-300 bg-white p-3 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-stone-900">
                          {item.title}
                        </h3>
                        <p className="mt-0.5 text-sm text-stone-600">
                          {item.expected}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        {STATUS_ORDER.map((status) => {
                          const meta = STATUS_META[status];
                          const active = item.status === status;
                          return (
                            <button
                              key={status}
                              type="button"
                              aria-label={meta.label}
                              aria-pressed={active}
                              title={
                                active
                                  ? `Clear ${meta.label.toLowerCase()}`
                                  : meta.label
                              }
                              onClick={() => toggleStatus(item, status)}
                              className={`flex h-9 w-9 items-center justify-center rounded-md border text-base ${
                                active
                                  ? meta.active
                                  : "border-stone-300 bg-white hover:bg-stone-50"
                              }`}
                            >
                              <span aria-hidden="true">{meta.icon}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-2 flex items-center gap-2">
                      <input
                        type="text"
                        value={item.notes}
                        onChange={(event) =>
                          changeNotes(item, event.target.value)
                        }
                        onBlur={() => saveNotes(item)}
                        placeholder={
                          item.status === null
                            ? "Notes (pick a result to save)"
                            : "Notes"
                        }
                        className="min-w-0 flex-1 rounded-md border border-stone-300 px-2 py-1.5 text-sm outline-none focus:border-stone-600"
                      />
                      {!item.builtin ? (
                        <button
                          type="button"
                          onClick={() => void deleteCase(item)}
                          className="shrink-0 text-xs font-semibold text-red-700 hover:underline"
                        >
                          Delete
                        </button>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}

          {automated.total > 0 ? (
            <details className="rounded-lg border border-stone-300 bg-white p-3">
              <summary className="cursor-pointer text-sm font-semibold text-stone-800">
                Automated — {automated.total} cases covered by Playwright
              </summary>
              <div className="mt-3 text-sm text-stone-600">
                <p>
                  These run headlessly. Failures surface via{" "}
                  <code className="rounded bg-stone-100 px-1 py-0.5 text-xs">
                    npm run test:e2e
                  </code>
                  .
                </p>
                <ul className="mt-2 space-y-1">
                  {automated.bySpec.map((entry) => (
                    <li key={entry.spec} className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs">{entry.spec}</span>
                      <span className="text-xs font-semibold">
                        {entry.count} {entry.count === 1 ? "case" : "cases"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </details>
          ) : null}

          <form
            onSubmit={(event) => void addCase(event)}
            className="rounded-lg border border-stone-300 bg-white p-4"
          >
            <h2 className="text-sm font-bold uppercase tracking-wide text-stone-500">
              Add a case
            </h2>
            <div className="mt-3 space-y-2">
              <input
                type="text"
                value={newSection}
                onChange={(event) => setNewSection(event.target.value)}
                placeholder="Section (optional, e.g. F. Extras)"
                className="w-full rounded-md border border-stone-300 px-2 py-1.5 text-sm outline-none focus:border-stone-600"
              />
              <input
                type="text"
                required
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                placeholder="Case title"
                className="w-full rounded-md border border-stone-300 px-2 py-1.5 text-sm outline-none focus:border-stone-600"
              />
              <textarea
                required
                value={newExpected}
                onChange={(event) => setNewExpected(event.target.value)}
                placeholder="Expected result"
                rows={2}
                className="w-full rounded-md border border-stone-300 px-2 py-1.5 text-sm outline-none focus:border-stone-600"
              />
            </div>
            <button
              type="submit"
              disabled={adding || newTitle.trim().length === 0 || newExpected.trim().length === 0}
              className="mt-3 rounded-lg border border-stone-400 bg-stone-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {adding ? "Adding…" : "Add case"}
            </button>
          </form>
        </div>
      )}
    </main>
  );
}
