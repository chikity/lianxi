export type AudioTriageVerdict = "pass" | "fail";

export interface AudioTriageRow {
  wordId: number;
  simplified: string;
  pinyinMarked: string;
  hskLevel: number;
  file: string;
  voice: "female" | "male";
  voiceId: string;
  attempt: number;
  verdict: AudioTriageVerdict | null;
  reasons: string[];
  comment: string | null;
  updatedAt: string;
  inManifest: boolean;
}

export interface AudioTriageCounts {
  pass: number;
  fail: number;
  untriaged: number;
  total: number;
}

export interface AudioTriageResponse {
  level: number;
  levels: number[];
  rows: AudioTriageRow[];
  counts: AudioTriageCounts;
}

export interface RegenerateResult {
  wordId: number;
  ok: boolean;
  attempt?: number;
  seed?: number;
  voice?: string;
  error?: string;
}

export interface RegenerateResponse {
  ok: boolean;
  results: RegenerateResult[];
  error?: string;
}
