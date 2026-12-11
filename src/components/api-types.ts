export type TermType = "word" | "hanzi";

export interface ForecastDay {
  date: string;
  count: number;
}

export type NewTermOrder = "list" | "random" | "reverse";

export interface PileSettingsFields {
  quizSize: number;
  newPerQuiz: number;
  maxNewPerDay: number;
  newTermOrder: NewTermOrder;
  mixInMax: number;
  pace: Pace;
  reviewsFirst: boolean;
}

export interface Schedule extends PileSettingsFields {
  id: number;
  name: string;
  termType: TermType;
  dueCount: number;
  newAvailable: number;
  frozen: boolean;
  /** UTC "YYYY-MM-DD" days where new reviews should not land. */
  holidayDays: string[];
  forecast: ForecastDay[];
}

export interface SchedulesResponse {
  schedules: Schedule[];
}

export type Persona = "fresh" | "some" | "place";
export type Pace = "relaxed" | "normal" | "review_only";

export interface DailyChallenge {
  kind: string;
  label: string;
  target: number;
  progress: number;
  done: boolean;
  xpAwarded: boolean;
}

export interface HeatmapDay {
  date: string;
  answered: number;
  correct: number;
}

export interface StatsResponse {
  xp: number;
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  onboardingCompleted: boolean;
  preferTraditional: boolean;
  theme: ThemeMode;
  dailies: DailyChallenge[];
  heatmap: HeatmapDay[];
  windowStats: WindowStats;
}

export type ThemeMode = "light" | "dark" | "system";

export type StatsWindowKey = "today" | "thisWeek" | "lastWeek" | "allTime";

export interface CategoryWindowStats {
  termsStudied: number;
  questions: number;
  correct: number;
  accuracyPercent: number;
  newTerms: number;
}

export type CategoryStats = Record<StatsWindowKey, CategoryWindowStats>;

export interface WindowStats {
  words: CategoryStats;
  hanzi: CategoryStats;
  sentences: CategoryStats;
}

export interface ScheduleTerm {
  id: number;
  simplified: string;
  traditional: string;
  pinyinMarked: string;
}

export interface ScheduleTermsResponse {
  total: number;
  page: number;
  pageSize: number;
  terms: ScheduleTerm[];
}

export interface PlacementLevelSamples {
  level: number;
  words: ScheduleTerm[];
}

export interface PlacementSamplesResponse {
  levels: PlacementLevelSamples[];
}

export interface OnboardingCompleteResponse {
  ok: boolean;
  marked: number;
}

export interface BulkMasteryResponse {
  marked: number;
  skipped: number;
}

export interface WordSearchResult {
  id: number;
  simplified: string;
  traditional: string;
  pinyinMarked: string;
  definitions: string[];
  mastery: number | null;
  /** True for a custom word owned by the current user. */
  ownWord?: boolean;
}

export interface HanziSearchResult {
  id: number;
  char: string;
  traditional: string;
  strokeCount: number;
  pinyinMarked: string;
  meanings: string[];
  mastery: number | null;
}

export type SearchResult = WordSearchResult | HanziSearchResult;

export interface SearchResponse {
  total: number;
  page: number;
  pageSize: number;
  results: SearchResult[];
}

export type AnalyzerSegmentKind = "word" | "char" | "unknown";

export interface AnalyzerSegment {
  text: string;
  termId: number | null;
  kind: AnalyzerSegmentKind;
  pinyin: string;
  gloss: string;
  hskLevel: number | null;
  mastery: number | null;
}

export interface AnalyzerLevelStat {
  level: number;
  total: number;
  known: number;
}

export interface AnalyzerStats {
  chars: number;
  words: number;
  uniqueUnknown: number;
  knownPercent: number;
  byLevel: AnalyzerLevelStat[];
}

export interface AnalyzerResponse {
  segments: AnalyzerSegment[];
  stats: AnalyzerStats;
}

export interface CreateAnalyzerScheduleResponse {
  ok: true;
  scheduleId: number;
  name: string;
  termCount: number;
}

export type StudyPadTermType = "word" | "hanzi";

export interface StudyPadItem {
  termType: StudyPadTermType;
  termId: number;
  simplified?: string;
  char?: string;
  pinyin: string;
  firstDef: string;
  mastery: number | null;
  /** True for a custom word created by the current user. */
  ownWord?: boolean;
}

export interface StudyPadResponse {
  items: StudyPadItem[];
}

export interface StudyPadToggleResponse {
  inPad: boolean;
}

export interface CreateCustomWordResponse {
  ok: true;
  wordId: number;
  existed?: boolean;
  inPad?: boolean;
}

export interface CreateStudyPadScheduleResponse {
  ok: true;
  scheduleId: number;
  name: string;
  termCount: number;
}

export interface SentenceToken {
  word: string;
  pinyin: string;
  gloss: string;
}

export interface SentenceAlignmentSpan {
  start: number;
  length: number;
}

export interface SentenceView {
  id: string;
  chinese: string;
  traditional: string;
  pinyinMarked: string;
  translationEn: string;
  hskLevel: number;
  charKnown: boolean[];
  tokens?: SentenceToken[];
  alignment?: (SentenceAlignmentSpan | null)[];
}

export interface GrammarPointSummary {
  key: string;
  display: string;
  level: number;
  frequency: number;
  hasExplanation: boolean;
}

export interface GrammarIndexResponse {
  points: GrammarPointSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface GrammarPointResponse {
  point: {
    key: string;
    display: string;
    firstSeenLevel: number;
  };
  level: number;
  frequency: number;
  explanation: string | null;
  explanationProvenance: string | null;
  sentences: SentenceView[];
}

export interface TermMastery {
  vector: string;
  level: number;
  dueAt: string;
  correctCount: number;
  wrongCount: number;
}

export interface WordTermResponse {
  id: number;
  simplified: string;
  traditional: string;
  pinyinNum: string;
  pinyinMarked: string;
  tones: number[];
  definitions: string[];
  hskLevel: number;
  mastery: TermMastery[];
  sentences: SentenceView[];
}

export interface HanziReading {
  pinyinNum: string;
  pinyinMarked: string;
  gloss: string[];
}

export interface HanziTermResponse {
  id: number;
  char: string;
  traditional: string;
  strokeCount: number;
  strokeData: CharacterStrokeData | null;
  readings: HanziReading[];
  meanings: string[];
  hskMinLevel: number;
  mastery: TermMastery[];
  sentences: SentenceView[];
}

export type QuestionVector =
  | "hanzi→pinyin"
  | "hanzi→meaning"
  | "meaning→hanzi"
  | "reading"
  | "meaning";

export type InputMode = "pinyin" | "mc" | "hanzi" | "write";

export interface CharacterStrokeData {
  char: string;
  strokes: string[];
  medians: number[][][];
}

export interface QuestionOption {
  id: string;
  text: string;
}

export interface Question {
  qid: string;
  kind: "review" | "new";
  vector: QuestionVector;
  prompt: string;
  inputMode: InputMode;
  options?: QuestionOption[];
  introduction?: CorrectAnswer;
  pinyin?: string;
  strokeData?: CharacterStrokeData | null;
  sentenceCharKnown?: boolean[];
  blank?: { start: number; length: number };
}

export interface StartQuizResponse {
  sessionId: number;
  questions: Question[];
}

export type ActiveQuizResponse =
  | { active: false }
  | {
      active: true;
      sessionId: number;
      doneCount: number;
      total: number;
      /** Whole-round progress across the resumed session's question logs. */
      stats?: {
        totalAnswered: number;
        firstAttempts: number;
        firstTryCorrect: number;
      };
      questions: Question[];
    };

export interface CorrectAnswer {
  simplified: string;
  traditional: string;
  pinyinMarked: string;
  tones: number[];
  definitions: string[];
  exampleSentences?: SentenceView[];
  charKnown?: boolean[];
}

export interface AnswerResponse {
  correct: boolean;
  firstAttempt: boolean;
  correctAnswer: CorrectAnswer;
}

export interface OkResponse {
  ok: boolean;
}

export interface FreezeScheduleResponse {
  ok: boolean;
  frozen: boolean;
}

export interface HolidayScheduleResponse {
  ok: boolean;
  holidayDays: string[];
}

export interface PileSettingsResponse {
  ok: boolean;
  settings: PileSettingsFields;
}

export interface RollbackResponse {
  ok: boolean;
  shifted: number;
  daysBack: number;
  from: string;
  to: string;
  semantics: string;
}

export interface AudioSpikeEntry {
  file: string;
  pinyin: string;
  voice: string;
}

export interface AudioSpikeResponse {
  enabled: boolean;
  entries: Record<string, AudioSpikeEntry>;
}
