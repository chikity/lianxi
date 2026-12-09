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
