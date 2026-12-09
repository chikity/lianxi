export type TermType = "word" | "hanzi";

export interface Schedule {
  id: number;
  name: string;
  termType: TermType;
  dueCount: number;
  newAvailable: number;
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
  dailies: DailyChallenge[];
  heatmap: HeatmapDay[];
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
  readings: HanziReading[];
  meanings: string[];
  hskMinLevel: number;
  mastery: TermMastery[];
}

export type QuestionVector =
  | "hanzi→pinyin"
  | "hanzi→meaning"
  | "meaning→hanzi"
  | "reading"
  | "meaning";

export type InputMode = "pinyin" | "mc" | "hanzi";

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
}

export interface StartQuizResponse {
  sessionId: number;
  questions: Question[];
}

export interface CorrectAnswer {
  simplified: string;
  traditional: string;
  pinyinMarked: string;
  tones: number[];
  definitions: string[];
}

export interface AnswerResponse {
  correct: boolean;
  firstAttempt: boolean;
  correctAnswer: CorrectAnswer;
}

export interface OkResponse {
  ok: boolean;
}
