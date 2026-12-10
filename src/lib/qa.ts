import { asc, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { qaCases, qaResults } from "@/db/schema";

export type QaStatus = "pass" | "fail" | "concern";

export type QaCaseView = {
  id: number;
  section: string;
  title: string;
  expected: string;
  builtin: boolean;
  status: QaStatus | null;
  notes: string;
};

type QaSeedCase = {
  section: string;
  title: string;
  expected: string;
};

/**
 * The 25 seed cases from docs/manual-qa.md (sections A–E). Idempotent seeding
 * is guarded by a count check in `ensureQaSeeded`.
 */
export const QA_SEED_CASES: readonly QaSeedCase[] = [
  // A. Onboarding + placement
  {
    section: "A. Onboarding + placement",
    title: 'Fresh email → persona "I already know some" → probe step',
    expected: "5 random words per HSK level, tap-to-toggle stickers",
  },
  {
    section: "A. Onboarding + placement",
    title: "Tick 3+ in HSK 1 and 3+ in HSK 2",
    expected: 'Live hint reads "Looking like HSK 2"',
  },
  {
    section: "A. Onboarding + placement",
    title: "Finish (Relaxed) → slip",
    expected:
      "Confirms HSK 2 placement + words set aside; the words pile then starts from HSK 2 material",
  },
  {
    section: "A. Onboarding + placement",
    title: "Pace = Relaxed → study the words pile",
    expected:
      "Exactly 3 new words per round (not 6). ⚠️ accounts onboarded before the fix need one re-run of Adjust setup",
  },
  {
    section: "A. Onboarding + placement",
    title: '"Fresh start" persona',
    expected: "Skips the probe entirely",
  },

  // B. Study loop
  {
    section: "B. Study loop",
    title: "Answer one wrong",
    expected: "Progress bar still advances; missed card returns later",
  },
  {
    section: "B. Study loop",
    title: "Miss the same card 3×",
    expected: '"We\'ll set this one aside" slip; the round completes',
  },
  {
    section: "B. Study loop",
    title: "Refresh mid-round",
    expected: "Counter resumes (not 0/N); previously-missed card returns",
  },
  {
    section: "B. Study loop",
    title: "Answer 中国 / 谢谢 / 东西 correctly",
    expected: "Speaker button plays the Tingting placeholder audio",
  },
  {
    section: "B. Study loop",
    title: "哥哥's example sentence",
    expected: 'Tint covers the full phrase "older brother" (not just "older")',
  },
  {
    section: "B. Study loop",
    title: "书在床上，不在地上 example",
    expected:
      'Partial washes; the second 在/上 left plain (no "the"-style false matches)',
  },

  // C. The four piles
  {
    section: "C. The four piles",
    title: "Words pile",
    expected: "Lesson card → recall-first MC → feedback with examples",
  },
  {
    section: "C. The four piles",
    title: "Hanzi pile — draw 一 in the practice paper",
    expected:
      "Stroke-graded quiz works; is ≤2-mistake strictness right for your mouse/trackpad?",
  },
  {
    section: "C. The four piles",
    title: "Tones pile",
    expected: "`1 · 4`-style tone-sequence options",
  },
  {
    section: "C. The four piles",
    title: "Sentences pile",
    expected: "Translation MC + the taped blank-slot question",
  },
  {
    section: "C. The four piles",
    title: "Freeze the tones pile → thaw",
    expected: "Icy card, Study hidden; thaw → study works again",
  },

  // D. Search + sheets
  {
    section: "D. Search + sheets",
    title: "Search `zhongguo`",
    expected: "Finds 中国",
  },
  {
    section: "D. Search + sheets",
    title: "Search `thank`",
    expected: "Finds 谢谢",
  },
  {
    section: "D. Search + sheets",
    title: "Hanzi tab, search `5`",
    expected: "5-stroke characters",
  },
  {
    section: "D. Search + sheets",
    title: "Tap a result → term sheet",
    expected:
      "Mastery chips; A bit / Well / Very well buttons adjust mastery",
  },
  {
    section: "D. Search + sheets",
    title: "简/繁 toggle",
    expected: "Quiz prompts + displays switch script",
  },

  // E. Judgment calls
  {
    section: "E. Judgment calls",
    title:
      'Copy voice ("Nice one — that\'s it", "pen ready, memory first") — keep / soften / revoice?',
    expected: "Judgment call — record your take",
  },
  {
    section: "E. Judgment calls",
    title: "Probe sampling — fair and representative, or drawing obscure words?",
    expected: "Judgment call — record your take",
  },
  {
    section: "E. Judgment calls",
    title: "Tingting's tones as placeholder audio — tolerable until Breeze?",
    expected: "Judgment call — record your take",
  },
  {
    section: "E. Judgment calls",
    title:
      "Anything visually off in the partial washes / taped blank slot / frozen card?",
    expected: "Judgment call — record your take",
  },
];

/** Insert the seed cases when the catalogue is empty (count guard). */
export async function ensureQaSeeded(): Promise<void> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(qaCases);

  if ((row?.count ?? 0) > 0) return;

  await db.insert(qaCases).values(
    QA_SEED_CASES.map((seed) => ({
      section: seed.section,
      title: seed.title,
      expected: seed.expected,
      builtin: true,
    })),
  );
}

/** All cases + their single result row, ordered by section then id. */
export async function loadQaCases(): Promise<QaCaseView[]> {
  const rows = await db
    .select({
      id: qaCases.id,
      section: qaCases.section,
      title: qaCases.title,
      expected: qaCases.expected,
      builtin: qaCases.builtin,
      status: qaResults.status,
      notes: qaResults.notes,
    })
    .from(qaCases)
    .leftJoin(qaResults, eq(qaResults.caseId, qaCases.id))
    .orderBy(asc(qaCases.section), asc(qaCases.id));

  return rows.map((row) => ({
    id: row.id,
    section: row.section,
    title: row.title,
    expected: row.expected,
    builtin: row.builtin,
    status:
      row.status === "pass" || row.status === "fail" || row.status === "concern"
        ? row.status
        : null,
    notes: row.notes ?? "",
  }));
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
      lines.push(
        `| ${code} | (review) | ${markdownCell(what)} | |`,
      );
    }
  }

  lines.push("");
  return lines.join("\n");
}
