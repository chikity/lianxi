import { normalizeTypedPinyin } from "@/lib/srs/pinyin";

/** Search and hanzi-reading payloads carry marked pinyin but no tone array. */
export function tonesFromMarkedPinyin(pinyinMarked: string): number[] {
  return normalizeTypedPinyin(pinyinMarked).map((part) => part.tone ?? 0);
}
