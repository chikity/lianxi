import { describe, expect, it } from "vitest";

import { segment } from "./segment";

const dictionary = new Set([
  "你好",
  "世界",
  "你",
  "好",
  "中国",
  "中国人",
  "我",
]);

describe("segment", () => {
  it("splits known multi-character words correctly", () => {
    expect(segment("你好世界", dictionary)).toEqual([
      { token: "你好", known: true },
      { token: "世界", known: true },
    ]);
  });

  it("prefers the longest dictionary match", () => {
    expect(segment("中国人", dictionary)).toEqual([
      { token: "中国人", known: true },
    ]);
  });

  it("falls back to shorter known words", () => {
    expect(segment("你我", dictionary)).toEqual([
      { token: "你", known: true },
      { token: "我", known: true },
    ]);
  });

  it("emits unknown runs one character at a time", () => {
    expect(segment("abc", dictionary)).toEqual([
      { token: "a", known: false },
      { token: "b", known: false },
      { token: "c", known: false },
    ]);
  });

  it("handles mixed known and unknown input", () => {
    expect(segment("我x你好", dictionary)).toEqual([
      { token: "我", known: true },
      { token: "x", known: false },
      { token: "你好", known: true },
    ]);
  });

  it("returns an empty array for empty input", () => {
    expect(segment("", dictionary)).toEqual([]);
  });

  it("treats every character as unknown with an empty dictionary", () => {
    expect(segment("你好", new Set())).toEqual([
      { token: "你", known: false },
      { token: "好", known: false },
    ]);
  });
});
