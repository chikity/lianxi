import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export type ScheduleSettings = {
  /** questions per quiz round */
  quizSize: number;
  /** null = "as much as I can" */
  dailyGoal: number | null;
  /** new terms introduced per quiz */
  newPerQuiz: number;
  maxNewPerDay: number;
  pace: "relaxed" | "normal" | "review_only";
  /** don't introduce new terms until today's reviews are done */
  reviewsFirst: boolean;
  vectors: string[];
};

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull(),
    displayName: text("display_name"),
    xp: integer("xp").notNull().default(0),
    /** null until the user finishes the welcome wizard */
    onboardingCompletedAt: timestamp("onboarding_completed_at", {
      withTimezone: true,
    }),
    /** display script preference: false = simplified first, true = traditional first */
    preferTraditional: boolean("prefer_traditional").notNull().default(false),
    /** "light" | "dark" | "system" */
    theme: text("theme").notNull().default("system"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email)],
);

export const sessions = pgTable("sessions", {
  token: text("token").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const words = pgTable(
  "words",
  {
    id: serial("id").primaryKey(),
    simplified: text("simplified").notNull(),
    traditional: text("traditional").notNull(),
    /** "ni3 hao3" */
    pinyinNum: text("pinyin_num").notNull(),
    /** "nǐ hǎo" */
    pinyinMarked: text("pinyin_marked").notNull(),
    /** [3, 3] — citation tones, one per syllable */
    tones: jsonb("tones").$type<number[]>().notNull(),
    definitions: jsonb("definitions").$type<string[]>().notNull(),
    hskLevel: integer("hsk_level").notNull(),
    frequencyRank: integer("frequency_rank"),
    /** null = library word; set = a user's custom word */
    ownerUserId: integer("owner_user_id").references(() => users.id, {
      onDelete: "cascade",
    }),
  },
  (t) => [
    uniqueIndex("words_simplified_pinyin_idx").on(t.simplified, t.pinyinNum),
    index("words_owner_idx").on(t.ownerUserId),
  ],
);

/**
 * Audio QA gate for generated word audio: one row per word, latest generation
 * attempt + human verdict. A null verdict means untriaged (or untriaged after
 * regeneration); failed reasons/comment survive regeneration for context.
 */
export const audioTriage = pgTable("audio_triage", {
  wordId: integer("word_id")
    .primaryKey()
    .references(() => words.id, { onDelete: "cascade" }),
  attempt: integer("attempt").notNull().default(1),
  /** null = untriaged, "pass" | "fail" */
  verdict: text("verdict"),
  reasons: jsonb("reasons").$type<string[]>().notNull().default([]),
  comment: text("comment"),
  /** Account that last marked the verdict or regenerated this word. */
  triagedBy: integer("triaged_by").references(() => users.id, {
    onDelete: "set null",
  }),
  /** Set when a round is locked in (passed rows leave the active queue). */
  lockedAt: timestamp("locked_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type HanziReading = {
  pinyinNum: string;
  pinyinMarked: string;
  gloss: string[];
};
export const hanzi = pgTable(
  "hanzi",
  {
    id: serial("id").primaryKey(),
    char: text("char").notNull(),
    traditional: text("traditional"),
    /** per-reading dictionary entries (polyphones get multiple) */
    readings: jsonb("readings").$type<HanziReading[]>().notNull(),
    meanings: jsonb("meanings").$type<string[]>().notNull(),
    strokeCount: integer("stroke_count").notNull(),
    /** Hanzi Writer format: { strokes: [svgPath], medians: [point arrays] } */
    strokeData: jsonb("stroke_data").$type<{
      strokes: string[];
      medians: number[][][];
    } | null>(),
    hskMinLevel: integer("hsk_min_level").notNull(),
  },
  (t) => [uniqueIndex("hanzi_char_idx").on(t.char)],
);

export const schedules = pgTable("schedules", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  /** "word" | "hanzi" */
  termType: text("term_type").notNull(),
  settings: jsonb("settings").$type<ScheduleSettings>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const scheduleTerms = pgTable(
  "schedule_terms",
  {
    id: serial("id").primaryKey(),
    scheduleId: integer("schedule_id")
      .notNull()
      .references(() => schedules.id, { onDelete: "cascade" }),
    termId: integer("term_id").notNull(),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("schedule_terms_schedule_idx").on(t.scheduleId, t.position)],
);

export const masteryStates = pgTable(
  "mastery_states",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** "word" | "hanzi" */
    termType: text("term_type").notNull(),
    termId: integer("term_id").notNull(),
    /** question direction, e.g. "hanzi→pinyin" */
    vector: text("vector").notNull(),
    /** 0–9; 0 = introduced but not yet answered, 9 ≈ 8-month interval */
    level: integer("level").notNull().default(0),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull().defaultNow(),
    lastStudiedAt: timestamp("last_studied_at", { withTimezone: true }),
    introducedAt: timestamp("introduced_at", { withTimezone: true }),
    correctCount: integer("correct_count").notNull().default(0),
    wrongCount: integer("wrong_count").notNull().default(0),
  },
  (t) => [
    uniqueIndex("mastery_user_term_vector_idx").on(
      t.userId,
      t.termType,
      t.termId,
      t.vector,
    ),
    index("mastery_due_idx").on(t.userId, t.dueAt),
  ],
);

export const questionLogs = pgTable("question_logs", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  termType: text("term_type").notNull(),
  termId: integer("term_id").notNull(),
  vector: text("vector").notNull(),
  askedAt: timestamp("asked_at", { withTimezone: true }).notNull().defaultNow(),
  correct: boolean("correct").notNull(),
  given: text("given"),
  masteryBefore: integer("mastery_before").notNull(),
  masteryAfter: integer("mastery_after").notNull(),
  sessionId: integer("session_id"),
});

export const quizSessions = pgTable("quiz_sessions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  scheduleId: integer("schedule_id")
    .notNull()
    .references(() => schedules.id, { onDelete: "cascade" }),
  /** ordered Question[] snapshot for the round */
  queue: jsonb("queue").$type<unknown[]>().notNull(),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type SentenceToken = { word: string; pinyin: string; gloss: string };

export const sentences = pgTable(
  "sentences",
  {
    /** source id, e.g. "hsk1-0001" */
    id: text("id").primaryKey(),
    /** integer surrogate for mastery_states/schedule_terms (backfilled) */
    sid: integer("sid").notNull(),
    hskLevel: integer("hsk_level").notNull(),
    topic: text("topic"),
    sentenceType: text("sentence_type"),
    chinese: text("chinese").notNull(),
    traditional: text("traditional").notNull(),
    pinyinMarked: text("pinyin_marked").notNull(),
    pinyinNumbered: text("pinyin_numbered").notNull(),
    translationEn: text("translation_en").notNull(),
    tokens: jsonb("tokens").$type<SentenceToken[]>().notNull(),
    grammarPoints: jsonb("grammar_points").$type<string[]>().notNull(),
    /** source-relative audio paths; playback wiring is P1 */
    audioNormal: text("audio_normal"),
    audioSlow: text("audio_slow"),
  },
  (t) => [index("sentences_level_idx").on(t.hskLevel)],
);

/** sentence <-> dictionary word links, derived from sentence tokens */
export const sentenceWords = pgTable(
  "sentence_words",
  {
    id: serial("id").primaryKey(),
    sentenceId: text("sentence_id")
      .notNull()
      .references(() => sentences.id, { onDelete: "cascade" }),
    wordId: integer("word_id")
      .notNull()
      .references(() => words.id, { onDelete: "cascade" }),
  },
  (t) => [
    uniqueIndex("sentence_words_pair_idx").on(t.sentenceId, t.wordId),
    index("sentence_words_word_idx").on(t.wordId),
  ],
);
/**
 * Derived grammar catalogue: one row per normalized grammar point mentioned by
 * at least two sentences. Explanations are hand-drafted static content, so the
 * provenance column records "draft" rather than implying a verified source.
 */
export const grammarPoints = pgTable(
  "grammar_points",
  {
    id: serial("id").primaryKey(),
    /** normalized key: lowercased, punctuation stripped */
    key: text("key").notNull().unique(),
    /** display text from the first occurrence, e.g. "把字句" */
    display: text("display").notNull(),
    /** minimum hsk_level across the owning sentences */
    level: integer("level").notNull(),
    /** number of sentences that mention the point */
    frequency: integer("frequency").notNull(),
    /** up to 50 sentence ids, in encounter order */
    sentenceIds: jsonb("sentence_ids").$type<string[]>().notNull(),
    /** hsk level of the first sentence that mentioned the point */
    firstSeenLevel: integer("first_seen_level").notNull(),
    /** hand-drafted English explanation; null is an honest gap */
    explanation: text("explanation"),
    /** "draft" for hand-drafted content, null when absent */
    explanationProvenance: text("explanation_provenance"),
  },
  (t) => [index("grammar_points_level_idx").on(t.level)],
);
export const dailyChallenges = pgTable(
  "daily_challenges",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** UTC day key, YYYY-MM-DD */
    date: text("date").notNull(),
    /** "answers" | "correct" | "new_terms" */
    kind: text("kind").notNull(),
    xpAwarded: boolean("xp_awarded").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("daily_user_date_kind_idx").on(t.userId, t.date, t.kind)],
);

/** Manual-QA catalogue: seeded from docs/manual-qa.md plus custom cases. */
export const qaCases = pgTable("qa_cases", {
  id: serial("id").primaryKey(),
  /** Section label, e.g. "A. Onboarding + placement" */
  section: text("section").notNull(),
  title: text("title").notNull(),
  expected: text("expected").notNull(),
  builtin: boolean("builtin").notNull().default(true),
  /** True for cases covered by Playwright (read-only in the tracker). */
  automated: boolean("automated").notNull().default(false),
  /** Seed generation; 0 on legacy rows/custom cases so resync can replace them. */
  seedVersion: integer("seed_version").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** One result per QA case (upsert). Status null is represented by no row. */
export const qaResults = pgTable(
  "qa_results",
  {
    id: serial("id").primaryKey(),
    caseId: integer("case_id")
      .notNull()
      .references(() => qaCases.id, { onDelete: "cascade" }),
    /** "pass" | "fail" | "concern" */
    status: text("status").notNull(),
    notes: text("notes").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("qa_results_case_idx").on(t.caseId)],
);

/** StudyPad: terms collected while browsing (one row per user + term). */
export const studyPad = pgTable(
  "studypad",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** "word" | "hanzi" */
    termType: text("term_type").notNull(),
    termId: integer("term_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("studypad_user_term_idx").on(t.userId, t.termType, t.termId),
  ],
);
