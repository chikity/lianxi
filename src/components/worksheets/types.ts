export interface WorksheetStrokeData {
  strokes: string[];
  medians: number[][][];
}

export interface WorksheetChar {
  id: number;
  char: string;
  pinyin: string;
  meaning: string;
  strokeCount: number;
  strokeData: WorksheetStrokeData | null;
}

export interface WorksheetsResponse {
  chars: WorksheetChar[];
  skipped: string[];
  note: string | null;
}
