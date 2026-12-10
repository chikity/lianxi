import { and, asc, eq, lt, sql } from "drizzle-orm";

import { db } from "@/db";
import { qaCases, qaResults } from "@/db/schema";

export type QaStatus = "pass" | "fail" | "concern";

/** Bump to trigger a builtin-seed resync (custom cases are never deleted). */
export const SEED_VERSION = 1;

export type QaCaseView = {
  id: number;
  section: string;
  title: string;
  expected: string;
  builtin: boolean;
  automated: boolean;
  status: QaStatus | null;
  notes: string;
};

export type AutomatedSummary = {
  total: number;
  bySpec: { spec: string; count: number }[];
};

type QaSeedCase = {
  section: string;
  title: string;
  expected: string;
  automated: boolean;
};

const ONBOARDING_SPEC = "e2e/onboarding.spec.ts";
const STUDY_LOOP_SPEC = "e2e/study-loop.spec.ts";
const PILES_SPEC = "e2e/piles.spec.ts";
const SEARCH_SPEC = "e2e/search-sheets.spec.ts";

/**
 * Builtin catalogue. Sections A–D are covered by Playwright and shown
 * read-only; section E is the manual remainder.
 */
export const QA_SEED_CASES: readonly QaSeedCase[] = [
  // A. Onboarding + placement — automated
  {
    section: "A. Onboarding + placement",
    title: 'Fresh email → persona "I already know some" → probe step',
    expected: `5 random words per HSK level, tap-to-toggle stickers · ${ONBOARDING_SPEC}`,
    automated: true,
  },
  {
    section: "A. Onboarding + placement",
    title: "Tick 3+ in HSK 1 and 3+ in HSK 2",
    expected: `Live hint reads "Looking like HSK 2" · ${ONBOARDING_SPEC}`,
    automated: true,
  },
  {
    section: "A. Onboarding + placement",
    title: "Finish (Relaxed) → slip",
    expected: `Confirms HSK 2 placement + words set aside; every pile then starts above HSK 1 · ${ONBOARDING_SPEC}`,
    automated: true,
  },
  {
    section: "A. Onboarding + placement",
    title: "Pace = Relaxed → study the words pile",
    expected: `Exactly 3 new words per round (not 6) · ${ONBOARDING_SPEC}`,
    automated: true,
  },
  {
    section: "A. Onboarding + placement",
    title: '"Fresh start" persona',
    expected: `Skips the probe entirely · ${ONBOARDING_SPEC}`,
    automated: true,
  },

  // B. Study loop — automated
  {
    section: "B. Study loop",
    title: "Answer one wrong",
    expected: `Progress bar still advances; missed card returns later · ${STUDY_LOOP_SPEC}`,
    automated: true,
  },
  {
    section: "B. Study loop",
    title: "Miss the same card 3×",
    expected: `"We'll set this one aside" slip; the round completes · ${STUDY_LOOP_SPEC}`,
    automated: true,
  },
  {
    section: "B. Study loop",
    title: "Refresh mid-round",
    expected: `Counter resumes (not 0/N); previously-missed card returns · ${STUDY_LOOP_SPEC}`,
    automated: true,
  },
  {
    section: "B. Study loop",
    title: "Answer 中国 / 谢谢 / 东西 correctly",
    expected: `Sample-audio button points at /audio/spike/*.wav · ${STUDY_LOOP_SPEC}`,
    automated: true,
  },
  {
    section: "B. Study loop",
    title: "哥哥's example sentence",
    expected: `Tint covers the full phrase "older brother" (not just "older") · ${STUDY_LOOP_SPEC}`,
    automated: true,
  },
  {
    section: "B. Study loop",
    title: "书在床上，不在地上 example",
    expected: `Partial washes; the repeated 在 and "the" stay plain · ${STUDY_LOOP_SPEC}`,
    automated: true,
  },

  // C. The four piles — automated
  {
    section: "C. The four piles",
    title: "Words pile",
    expected: `Lesson card → recall-first MC → feedback with examples · ${PILES_SPEC}`,
    automated: true,
  },
  {
    section: "C. The four piles",
    title: "Hanzi pile — draw 一 in the practice paper",
    expected: `Practice pad renders; a scripted stroke completes/grades · ${PILES_SPEC}`,
    automated: true,
  },
  {
    section: "C. The four piles",
    title: "Tones pile",
    expected: `"N · N"-style tone-sequence options · ${PILES_SPEC}`,
    automated: true,
  },
  {
    section: "C. The four piles",
    title: "Sentences pile",
    expected: `Translation MC + the taped blank-slot question · ${PILES_SPEC}`,
    automated: true,
  },
  {
    section: "C. The four piles",
    title: "Freeze the tones pile → thaw",
    expected: `Icy card, Study hidden; thaw → study works again · ${PILES_SPEC}`,
    automated: true,
  },

  // D. Search + sheets — automated
  {
    section: "D. Search + sheets",
    title: "Search `zhongguo`",
    expected: `Finds 中国 · ${SEARCH_SPEC}`,
    automated: true,
  },
  {
    section: "D. Search + sheets",
    title: "Search `thank`",
    expected: `Finds 谢谢 · ${SEARCH_SPEC}`,
    automated: true,
  },
  {
    section: "D. Search + sheets",
    title: "Hanzi tab, search `5`",
    expected: `5-stroke characters · ${SEARCH_SPEC}`,
    automated: true,
  },
  {
    section: "D. Search + sheets",
    title: "Tap a result → term sheet",
    expected: `Mastery chips; "Well" stamps Lv 6 · ${SEARCH_SPEC}`,
    automated: true,
  },
  {
    section: "D. Search + sheets",
    title: "简/繁 toggle",
    expected: `Traditional becomes the primary display form · ${SEARCH_SPEC}`,
    automated: true,
  },

  // E. Judgment calls — the manual remainder
  {
    section: "E. Judgment calls",
    title:
      'Copy voice ("Nice one — that\'s it", "pen ready, memory first") — keep / soften / revoice?',
    expected:
      "Judgment: is the copy voice warm and motivating, or too much?",
    automated: false,
  },
  {
    section: "E. Judgment calls",
    title: "Probe sampling — fair and representative, or drawing obscure words?",
    expected:
      "Judgment: do the five-word samples feel representative, or obscure?",
    automated: false,
  },
  {
    section: "E. Judgment calls",
    title:
      "Anything visually off in the partial washes / taped blank slot / frozen card?",
    expected:
      "Judgment: do the washes, taped blank slot and frozen card read clearly and feel intentional?",
    automated: false,
  },
  {
    section: "E. Judgment calls",
    title: "Handwriting strictness on a real mouse/trackpad",
    expected:
      "Judgment: is the ≤2-mistake threshold comfortable on a real mouse/trackpad?",
    automated: false,
  },
  {
    section: "E. Judgment calls",
    title: "Placeholder audio acceptability (Tingting)",
    expected:
      "Judgment: is Tingting's placeholder audio acceptable until Breeze?",
    automated: false,
  },
  {
    section: "E. Judgment calls",
    title: "Overall pacing feel",
    expected: "Judgment: do rounds feel the right size and rhythm?",
    automated: false,
  },
];

/**
 * Resync the builtin catalogue when no row carries the current seed version.
 * Deletes only builtin rows from older seed versions (their qa_results cascade
 * away); user-added custom cases (builtin = false) are never deleted.
 */
export async function ensureQaSeeded(): Promise<void> {
  const [current] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(qaCases)
    .where(
      and(
        eq(qaCases.builtin, true),
        eq(qaCases.seedVersion, SEED_VERSION),
      ),
    );

  if ((current?.count ?? 0) > 0) return;

  await db.transaction(async (tx) => {
    await tx
      .delete(qaCases)
      .where(
        and(
          eq(qaCases.builtin, true),
          lt(qaCases.seedVersion, SEED_VERSION),
        ),
      );

    await tx.insert(qaCases).values(
      QA_SEED_CASES.map((seed) => ({
        section: seed.section,
        title: seed.title,
        expected: seed.expected,
        builtin: true,
        automated: seed.automated,
        seedVersion: SEED_VERSION,
      })),
    );
  });
}

/** All cases + their single result row, ordered by section then id. */
export async function loadQaCases(
  includeAutomated = false,
): Promise<QaCaseView[]> {
  const rows = await db
    .select({
      id: qaCases.id,
      section: qaCases.section,
      title: qaCases.title,
      expected: qaCases.expected,
      builtin: qaCases.builtin,
      automated: qaCases.automated,
      status: qaResults.status,
      notes: qaResults.notes,
    })
    .from(qaCases)
    .leftJoin(qaResults, eq(qaResults.caseId, qaCases.id))
    .where(includeAutomated ? undefined : eq(qaCases.automated, false))
    .orderBy(asc(qaCases.section), asc(qaCases.id));

  return rows.map((row) => ({
    id: row.id,
    section: row.section,
    title: row.title,
    expected: row.expected,
    builtin: row.builtin,
    automated: row.automated,
    status:
      row.status === "pass" || row.status === "fail" || row.status === "concern"
        ? row.status
        : null,
    notes: row.notes ?? "",
  }));
}

function specFromExpected(expected: string): string {
  const match = expected.match(/e2e\/[a-z0-9-]+\.spec\.ts/i);
  return match?.[0] ?? "unknown";
}

/** Counts of Playwright-covered cases, grouped by e2e spec. */
export async function loadAutomatedSummary(): Promise<AutomatedSummary> {
  const rows = await db
    .select({ expected: qaCases.expected })
    .from(qaCases)
    .where(eq(qaCases.automated, true));

  const counts = new Map<string, number>();
  for (const row of rows) {
    const spec = specFromExpected(row.expected);
    counts.set(spec, (counts.get(spec) ?? 0) + 1);
  }

  return {
    total: rows.length,
    bySpec: [...counts.entries()]
      .map(([spec, count]) => ({ spec, count }))
      .sort((a, b) => a.spec.localeCompare(b.spec)),
  };
}

function sectionLetter(section: string): string {
  const first = section.trim().charAt(0).toUpperCase();
  return first >= "A" && first <= "Z" ? first : "X";
}

function markdownCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ").trim();
}

function resultLabel(status: QaStatus | null): string {
  if (status === "pass") return "✅ pass";
  if (status === "fail") return "❌ fail";
  if (status === "concern") return "⚠️ concern";
  return "";
}

/** Markdown export matching the docs/manual-qa.md table layout. */
export function buildQaMarkdown(
  cases: readonly QaCaseView[],
  generatedAt: Date = new Date(),
): string {
  const groups = new Map<string, QaCaseView[]>();
  for (const qaCase of cases) {
    const bucket = groups.get(qaCase.section) ?? [];
    bucket.push(qaCase);
    groups.set(qaCase.section, bucket);
  }

  const lines: string[] = [
    "# Manual QA — findings log",
    "",
    `_Exported from /qa on ${generatedAt.toISOString()}._`,
    "",
  ];

  const findings: { code: string; item: QaCaseView }[] = [];

  for (const [section, sectionCases] of groups) {
    lines.push(
      `## ${section}`,
      "",
      "| ID | Case | Expected | Result | Notes |",
      "|---|---|---|---|---|",
    );

    sectionCases.forEach((item, index) => {
      const code = `${sectionLetter(section)}${index + 1}`;
      lines.push(
        `| ${code} | ${markdownCell(item.title)} | ${markdownCell(item.expected)} | ${resultLabel(item.status)} | ${markdownCell(item.notes)} |`,
      );
      if (item.status === "fail" || item.status === "concern") {
        findings.push({ code, item });
      }
    });

    lines.push("");
  }

  lines.push(
    "## Findings summary",
    "",
    "| ID | Severity (blocker / annoying / cosmetic) | What happened | Suggested fix (optional) |",
    "|---|---|---|---|",
  );

  if (findings.length === 0) {
    lines.push("| | | | |");
  } else {
    for (const { code, item } of findings) {
      const what = item.notes
        ? `${item.title} — ${item.notes}`
        : item.title;
      lines.push(`| ${code} | (review) | ${markdownCell(what)} | |`);
    }
  }

  lines.push("");
  return lines.join("\n");
}
