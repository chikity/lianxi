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
  /** Email local-part of the last account to mark/regenerate this row. */
  triagedBy: string | null;
  /** Locked rows are done for this round and hidden from the active triage list. */
  locked: boolean;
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
  /** Local-part of the account that ran the regeneration. */
  triagedBy?: string | null;
  error?: string;
}
