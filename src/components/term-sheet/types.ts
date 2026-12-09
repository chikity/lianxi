import type {
  HanziTermResponse,
  TermType,
  WordTermResponse,
} from "@/components/api-types";

export interface TermReference {
  type: TermType;
  id: number;
}

export type LoadedTerm =
  | { type: "word"; details: WordTermResponse }
  | { type: "hanzi"; details: HanziTermResponse };
