import { tone, type Color, type EditorColors, type TextLook } from "@lantharos/adler";
import { colors } from "@lantharos/kontur";
import type { Piece } from "../commands.ts";

export const looks: Record<string, TextLook> = {
  comment: { color: colors.muted, italic: true },
  string: { color: { light: "#3f7a45", dark: "#a5cf9f" } },
  constant: { color: { light: "#a35a1a", dark: "#e6b98a" } },
  keyword: { color: { light: "#8a3f8f", dark: "#d8a9dc" } },
  function: { color: { light: "#2f5fa8", dark: "#9dbdf0" } },
  type: { color: { light: "#14747c", dark: "#8fcfd0" } },
  property: { color: { light: "#14747c", dark: "#8fcfd0" } },
  operator: { color: colors.soft },
  heading: { color: colors.text, weight: 700 },
  strong: { weight: 700 },
  emphasis: { italic: true },
  link: { color: colors.secondary },
};

export const editorColors: EditorColors = {
  caret: colors.accent,
  line: colors.raised,
  number: { light: "#625e5980", dark: "#99999980" },
  currentNumber: colors.text,
  placeholder: colors.muted,
  fold: colors.control,
};

/** Coloured lines as the spans of one view. */
export const spansOf = (lines: Piece[][], ink: Color = colors.text) =>
  lines.flatMap((line, index) => [
    ...(index ? [{ text: "\n" }] : []),
    ...line.map(({ text, look }) => {
      const { color = ink, weight, italic } = (look && looks[look]) || {};
      return { text, color: tone(color), weight, italic };
    }),
  ]);
